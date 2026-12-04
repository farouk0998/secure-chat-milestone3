#include <map>
#include <mutex>
#include <sstream>
#include <libpq-fe.h>
#include <cstdlib>
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <crypt.h>
#include <openssl/crypto.h>
#include <iostream>
#include <csignal>
#include <memory>
#include <thread>
#include <cerrno>
#include <openssl/ssl.h>
#include <string>
#include <sys/socket.h>
#include <arpa/inet.h>
#include <unistd.h>

using namespace std;

const size_t FRAME_SIZE = 1024;
const string FRAME_KEY = "M3LocalPracticeKey";

bool isExit(const string& text) {
    return text == "exit" || text == "bye";
}

void transformFrame(unsigned char (&frame)[FRAME_SIZE]) {
    for (size_t i = 0; i < FRAME_SIZE; ++i) {
        frame[i] ^= static_cast<unsigned char>(FRAME_KEY[i % FRAME_KEY.size()]);
    }
}

bool sendFrame(SSL* tls, const string& text) {
    if (text.size() >= FRAME_SIZE || text.find('\0') != string::npos) {
        return false;
    }

    unsigned char frame[FRAME_SIZE] = {};
    for (size_t i = 0; i < text.size(); ++i) {
        frame[i] = static_cast<unsigned char>(text[i]);
    }
    transformFrame(frame);

    size_t sent = 0;
    while (sent < sizeof(frame)) {
        ssize_t count = SSL_write(tls, frame + sent, static_cast<int>(sizeof(frame) - sent));
        if (count <= 0) return false;
        sent += count;
    }
    return true;
}

bool receiveFrame(SSL* tls, string& text, bool hidePassword = false) {
    unsigned char frame[FRAME_SIZE];
    size_t received = 0;

    while (received < sizeof(frame)) {
        ssize_t count = SSL_read(tls, frame + received, static_cast<int>(sizeof(frame) - received));
        if (count <= 0) return false;
        received += count;
    }

    const string encrypted(reinterpret_cast<const char*>(frame), sizeof(frame));
    transformFrame(frame);

    size_t length = 0;
    while (length < sizeof(frame) && frame[length] != 0) {
        ++length;
    }
    if (length == sizeof(frame)) return false;

    text.assign(reinterpret_cast<const char*>(frame), length);

    if (hidePassword) {
        cout << "Password frame received" << endl;
        return true;
    }

    const char hex[] = "0123456789abcdef";
    cout << "Encrypted (hex): ";
    for (size_t i = 0; i < length; ++i) {
        unsigned char byte = static_cast<unsigned char>(encrypted[i]);
        cout << hex[byte >> 4] << hex[byte & 15];
    }
    cout << "\nDecrypted: " << text << endl;
    return true;
}

bool readInput(const string& prompt, string& text) {
    while (true) {
        cout << prompt;
        if (!getline(cin, text)) return false;
        if (text.size() < FRAME_SIZE && text.find('\0') == string::npos) return true;
        cout << "Enter a maximum of 1023 bytes with no null characters." << endl;
    }
}

struct ActiveClients {
    std::mutex mutex;
    std::map<int, int> sockets;
};

void closeClientSocket(ActiveClients& clients, int id, int socket) {
    std::lock_guard<std::mutex> lock(clients.mutex);
    clients.sockets.erase(id);
    close(socket);
}

void readServerCommands(std::shared_ptr<ActiveClients> clients) {
    std::string line;

    while (readInput("Server command (exit <id> or bye <id>): ", line)) {
        std::istringstream input(line);
        std::string command;
        std::string extra;
        int id = 0;

        if (!(input >> command) || !isExit(command)) {
            std::cout << "Use exit <id> or bye <id>." << std::endl;
            continue;
        }

        input >> std::ws;
        const bool useOnlyClient = input.eof();
        if (!useOnlyClient && (!(input >> id) || id < 1 || (input >> extra))) {
            std::cout << "Use exit <id> or bye <id>." << std::endl;
            continue;
        }

        std::lock_guard<std::mutex> lock(clients->mutex);
        if (useOnlyClient) {
            if (clients->sockets.size() != 1) {
                std::cout << "Specify a client ID with exit <id> or bye <id>."
                          << std::endl;
                continue;
            }
            id = clients->sockets.begin()->first;
        }

        const auto client = clients->sockets.find(id);
        if (client == clients->sockets.end()) {
            std::cout << "No active client with ID " << id << "." << std::endl;
        } else if (shutdown(client->second, SHUT_RDWR) == 0) {
            std::cout << "Disconnecting client " << id << "." << std::endl;
        } else {
            std::cout << "Could not disconnect client " << id << "." << std::endl;
        }
    }
}

bool verifyWebLogin(PGconn* db, const string& username, const string& password) {
    if (username.empty() || password.empty() || password.size() > 72 ||
        username.find('\0') != string::npos || password.find('\0') != string::npos) {
        return false;
    }

    const char* values[] = {username.c_str()};
    std::unique_ptr<PGresult, decltype(&PQclear)> result(
        PQexecParams(db, "SELECT password_hash FROM users WHERE username = $1",
                     1, nullptr, values, nullptr, nullptr, 0),
        PQclear);

    if (!result || PQresultStatus(result.get()) != PGRES_TUPLES_OK ||
        PQntuples(result.get()) != 1 || PQgetisnull(result.get(), 0, 0)) {
        return false;
    }

    const string hash = PQgetvalue(result.get(), 0, 0);
    if (hash.size() != 60 || hash.compare(0, 4, "$2b$") != 0) return false;

    crypt_data state{};
    const char* computed = crypt_r(password.c_str(), hash.c_str(), &state);
    return computed && std::char_traits<char>::length(computed) == hash.size() &&
           CRYPTO_memcmp(computed, hash.data(), hash.size()) == 0;
}

string hexEncode(const unsigned char* bytes, size_t length) {
    const char digits[] = "0123456789abcdef";
    string result;
    for (size_t i = 0; i < length; ++i) {
        result += digits[bytes[i] >> 4];
        result += digits[bytes[i] & 15];
    }
    return result;
}

bool loadMasterKey(unsigned char (&key)[32]) {
    const char* value = std::getenv("MASTER_KEY");
    if (!value) return false;

    const string hex(value);
    if (hex.size() != 64 ||
        hex.find_first_not_of("0123456789abcdefABCDEF") != string::npos) return false;

    for (size_t i = 0; i < sizeof(key); ++i) {
        key[i] = static_cast<unsigned char>(std::stoi(hex.substr(i * 2, 2), nullptr, 16));
    }
    return true;
}

string encryptForWeb(const string& text, const unsigned char* key) {
    unsigned char iv[12], tag[16];
    string ciphertext(text.size() + 16, '\0');
    auto* output = reinterpret_cast<unsigned char*>(&ciphertext[0]);
    int written = 0, finalBytes = 0;
    std::unique_ptr<EVP_CIPHER_CTX, decltype(&EVP_CIPHER_CTX_free)> ctx(
        EVP_CIPHER_CTX_new(), EVP_CIPHER_CTX_free);

    if (!ctx || RAND_bytes(iv, sizeof(iv)) != 1 ||
        EVP_EncryptInit_ex(ctx.get(), EVP_aes_256_gcm(), nullptr, key, iv) != 1 ||
        EVP_EncryptUpdate(ctx.get(), output, &written,
                          reinterpret_cast<const unsigned char*>(text.data()),
                          static_cast<int>(text.size())) != 1 ||
        EVP_EncryptFinal_ex(ctx.get(), output + written, &finalBytes) != 1 ||
        EVP_CIPHER_CTX_ctrl(ctx.get(), EVP_CTRL_GCM_GET_TAG, sizeof(tag), tag) != 1) {
        return {};
    }

    return hexEncode(iv, sizeof(iv)) + ":" + hexEncode(tag, sizeof(tag)) + ":" +
           hexEncode(output, written + finalBytes);
}

bool saveForWeb(PGconn* db, const string& username, const string& text,
                const unsigned char* masterKey) {
    unsigned char messageKey[32] = {
        0x71, 0x2a, 0x9f, 0x04, 0xc8, 0x53, 0x16, 0xbd,
        0x38, 0xe2, 0x65, 0x0b, 0xa7, 0x49, 0xdc, 0x82,
        0xf1, 0x34, 0x6e, 0x95, 0x0d, 0xb3, 0x57, 0xca,
        0x4f, 0x88, 0x21, 0xe6, 0x63, 0xab, 0x0c, 0xd9
    };
    const string wrapped = encryptForWeb(hexEncode(messageKey, sizeof(messageKey)), masterKey);
    const string encrypted = encryptForWeb(text, messageKey);
    OPENSSL_cleanse(messageKey, sizeof(messageKey));
    if (wrapped.empty() || encrypted.empty()) return false;

    const char* values[] = {username.c_str(), wrapped.c_str(), encrypted.c_str()};
    std::unique_ptr<PGresult, decltype(&PQclear)> result(
        PQexecParams(db,
            "WITH new_session AS ("
            "  INSERT INTO chat_sessions (user_id, wrapped_key, ended_at)"
            "  SELECT u.id, $2::text, now() FROM users u WHERE u.username = $1"
            "  AND EXISTS (SELECT 1 FROM role_permissions rp"
            "    JOIN permissions p ON p.id = rp.permission_id"
            "    WHERE rp.role_id = u.role_id AND p.name = 'send_message')"
            "  RETURNING id, user_id"
            ") INSERT INTO messages (sender_id, chat_session_id, encrypted_text)"
            " SELECT user_id, id, $3::text FROM new_session RETURNING id",
            3, nullptr, values, nullptr, nullptr, 0),
        PQclear);

    return result && PQresultStatus(result.get()) == PGRES_TUPLES_OK &&
           PQntuples(result.get()) == 1;
}

bool decodeHex(const string& hex, string& bytes) {
    if (hex.size() % 2 != 0 ||
        hex.find_first_not_of("0123456789abcdefABCDEF") != string::npos) {
        return false;
    }

    bytes.clear();
    for (size_t i = 0; i < hex.size(); i += 2) {
        bytes += static_cast<char>(std::stoi(hex.substr(i, 2), nullptr, 16));
    }
    return true;
}

bool decryptFromWeb(const string& packed, const unsigned char* key, string& text) {
    const size_t first = packed.find(':');
    if (first == string::npos) return false;
    const size_t second = packed.find(':', first + 1);
    if (second == string::npos) return false;

    string iv, tag, ciphertext;
    if (!decodeHex(packed.substr(0, first), iv) || iv.size() != 12 ||
        !decodeHex(packed.substr(first + 1, second - first - 1), tag) || tag.size() != 16 ||
        !decodeHex(packed.substr(second + 1), ciphertext)) {
        return false;
    }

    string plaintext(ciphertext.size() + 16, '\0');
    auto* output = reinterpret_cast<unsigned char*>(&plaintext[0]);
    int written = 0;
    int finalBytes = 0;
    std::unique_ptr<EVP_CIPHER_CTX, decltype(&EVP_CIPHER_CTX_free)> ctx(
        EVP_CIPHER_CTX_new(), EVP_CIPHER_CTX_free);

    if (!ctx ||
        EVP_DecryptInit_ex(ctx.get(), EVP_aes_256_gcm(), nullptr, key,
                          reinterpret_cast<const unsigned char*>(iv.data())) != 1 ||
        EVP_DecryptUpdate(ctx.get(), output, &written,
                          reinterpret_cast<const unsigned char*>(ciphertext.data()),
                          static_cast<int>(ciphertext.size())) != 1 ||
        EVP_CIPHER_CTX_ctrl(ctx.get(), EVP_CTRL_GCM_SET_TAG, 16, &tag[0]) != 1 ||
        EVP_DecryptFinal_ex(ctx.get(), output + written, &finalBytes) != 1) {
        return false;
    }

    text.assign(plaintext.data(), written + finalBytes);
    return true;
}

string latestWebMessage(PGconn* db, const string& username,
                        const unsigned char* masterKey, string* cursor = nullptr) {
    const char* values[] = {username.c_str(), cursor ? cursor->c_str() : nullptr};
    std::unique_ptr<PGresult, decltype(&PQclear)> result(
        PQexecParams(db,
            "SELECT sender.username, m.encrypted_text, s.wrapped_key, m.id "
            "FROM messages m JOIN users sender ON sender.id = m.sender_id "
            "JOIN chat_sessions s ON s.id = m.chat_session_id "
            "WHERE EXISTS (SELECT 1 FROM users u "
            "JOIN role_permissions rp ON rp.role_id = u.role_id "
            "JOIN permissions p ON p.id = rp.permission_id "
            "WHERE u.username = $1 AND p.name = 'read_messages') "
            "AND ($2::integer IS NULL OR m.id > $2::integer) "
            "ORDER BY CASE WHEN $2::integer IS NOT NULL THEN m.id END ASC, m.id DESC LIMIT 1",
            2, nullptr, values, nullptr, nullptr, 0),
        PQclear);

    if (!result || PQresultStatus(result.get()) != PGRES_TUPLES_OK) {
        return "Could not read chat history.";
    }
    if (PQntuples(result.get()) == 0) {
        return cursor ? "" : "No messages available.";
    }
    if (cursor) *cursor = PQgetvalue(result.get(), 0, 3);

    string keyHex, key, text;
    if (!decryptFromWeb(PQgetvalue(result.get(), 0, 2), masterKey, keyHex) ||
        !decodeHex(keyHex, key) || key.size() != 32) {
        return "Could not decrypt the latest message key.";
    }

    const bool decrypted = decryptFromWeb(PQgetvalue(result.get(), 0, 1),
        reinterpret_cast<const unsigned char*>(key.data()), text);
    OPENSSL_cleanse(&key[0], key.size());
    OPENSSL_cleanse(&keyHex[0], keyHex.size());

    if (!decrypted) return "Could not decrypt the latest message.";
    string reply = string(PQgetvalue(result.get(), 0, 0)) + ": " + text;
    if (reply.size() > 1023 || reply.find('\0') != string::npos) {
        return "The latest message cannot fit in a client frame.";
    }
    return reply;
}

int main() {
    std::signal(SIGPIPE, SIG_IGN);
    std::unique_ptr<PGconn, decltype(&PQfinish)> db(
        PQconnectdb("connect_timeout=5"), PQfinish);
    if (PQstatus(db.get()) != CONNECTION_OK) {
        cerr << "Database connection failed: " << PQerrorMessage(db.get());
        return 1;
    }

    cout << "Connected to database: " << PQdb(db.get()) << endl;
    std::shared_ptr<SSL_CTX> context(
        SSL_CTX_new(TLS_server_method()), SSL_CTX_free);
    if (!context ||
        !SSL_CTX_set_min_proto_version(context.get(), TLS1_2_VERSION) ||
        SSL_CTX_use_certificate_file(context.get(), "tls/server.crt", SSL_FILETYPE_PEM) != 1 ||
        SSL_CTX_use_PrivateKey_file(context.get(), "tls/server.key", SSL_FILETYPE_PEM) != 1 ||
        SSL_CTX_check_private_key(context.get()) != 1) {
        cerr << "Could not load the TLS certificate or key." << endl;
        return 1;
    }

    int serverSocket = socket(AF_INET, SOCK_STREAM, 0);
    if (serverSocket == -1) {
        cerr << "Socket creation failed" << endl;
        return 1;
    }

    int reuseAddress = 1;
    if (setsockopt(serverSocket, SOL_SOCKET, SO_REUSEADDR,
                   &reuseAddress, sizeof(reuseAddress)) == -1) {
        cerr << "Could not configure socket" << endl;
        close(serverSocket);
        return 1;
    }

    sockaddr_in address = {};
    address.sin_family = AF_INET;
    address.sin_port = htons(8080);
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    if (bind(serverSocket, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == -1 ||
        listen(serverSocket, 16) == -1) {
        cerr << "Could not start the server on port 8080" << endl;
        close(serverSocket);
        return 1;
    }

    cout << "Server waiting for client on 127.0.0.1:8080..." << endl;
    db.reset();

    auto clients = std::make_shared<ActiveClients>();
    auto handleClient = [context, clients](int clientId, int clientSocket) {
        std::unique_ptr<PGconn, decltype(&PQfinish)> db(
            PQconnectdb("connect_timeout=5"), PQfinish);
        if (PQstatus(db.get()) != CONNECTION_OK) {
            cerr << "Client database connection failed." << endl;
            closeClientSocket(*clients, clientId, clientSocket);
            return;
        }
        std::unique_ptr<SSL, decltype(&SSL_free)> tls(SSL_new(context.get()), SSL_free);
        if (!tls || SSL_set_fd(tls.get(), clientSocket) != 1 || SSL_accept(tls.get()) != 1) {
            cerr << "TLS handshake failed." << endl;
            closeClientSocket(*clients, clientId, clientSocket);
            return;
        }

        cout << "TLS connected: " << SSL_get_version(tls.get()) << endl;
        cout << "Client " << clientId << " connected." << endl;
        unsigned char masterKey[32];
        if (!loadMasterKey(masterKey)) {
            cerr << "MASTER_KEY must be 64 hex characters." << endl;
            closeClientSocket(*clients, clientId, clientSocket);
            return;
        }

        bool loggedIn = false;
        string signedInUsername;
        string pollCursor = "0";
        string message;

        while (receiveFrame(tls.get(), message)) {
            if (isExit(message)) break;

            if (message == "LOGIN") {
                if (loggedIn) {
                    if (!sendFrame(tls.get(), "Already logged in")) break;
                    continue;
                }

                if (!sendFrame(tls.get(), "Enter username:")) break;
                string username;
                if (!receiveFrame(tls.get(), username, true)) break;

                if (!sendFrame(tls.get(), "Enter password:")) break;

                string enteredPassword;
                if (!receiveFrame(tls.get(), enteredPassword, true)) break;

                loggedIn = verifyWebLogin(db.get(), username, enteredPassword);
                if (loggedIn) {
                    signedInUsername = username;
                    std::unique_ptr<PGresult, decltype(&PQclear)> latest(
                        PQexec(db.get(), "SELECT COALESCE(MAX(id), 0) FROM messages"), PQclear);
                    if (!latest || PQresultStatus(latest.get()) != PGRES_TUPLES_OK ||
                        PQntuples(latest.get()) != 1) {
                        loggedIn = false;
                        if (!sendFrame(tls.get(), "Could not start message polling.")) break;
                        continue;
                    }
                    pollCursor = PQgetvalue(latest.get(), 0, 0);
                }
                if (!sendFrame(tls.get(), loggedIn ? "Login successful" : "Wrong password")) {
                    break;
                }
                continue;
            }

            if (!loggedIn) {
                if (!sendFrame(tls.get(), "Please log in first")) break;
                continue;
            }

            if (message == "LOGOUT") {
                loggedIn = false;
                if (!sendFrame(tls.get(), "Logged out")) break;
                continue;
            }

            if (message == "/SYNC") {
                if (!sendFrame(tls.get(), latestWebMessage(
                        db.get(), signedInUsername, masterKey, &pollCursor))) {
                    break;
                }
                continue;
            }

            if (message == "HISTORY") {
                if (!sendFrame(tls.get(), latestWebMessage(db.get(), signedInUsername, masterKey))) {
                    break;
                }
                continue;
            }

            if (!saveForWeb(db.get(), signedInUsername, message, masterKey)) {
                if (!sendFrame(tls.get(), "Message could not be saved.")) break;
                continue;
            }

            cout << "Message saved to web chat." << endl;
            if (!sendFrame(tls.get(), "Message saved")) break;
        }

        SSL_shutdown(tls.get());
        closeClientSocket(*clients, clientId, clientSocket);
    };

    cout << "Multi-client mode ready on port 8080." << endl;
    std::thread(readServerCommands, clients).detach();
    int nextClientId = 1;

    while (true) {
        int clientSocket = accept(serverSocket, nullptr, nullptr);
        if (clientSocket < 0 && errno == EINTR) continue;
        if (clientSocket < 0) {
            cerr << "Could not accept a client." << endl;
            close(serverSocket);
            return 1;
        }

        const int clientId = nextClientId++;
        {
            std::lock_guard<std::mutex> lock(clients->mutex);
            clients->sockets.emplace(clientId, clientSocket);
        }

        try {
            std::thread(handleClient, clientId, clientSocket).detach();
        } catch (const std::system_error&) {
            cerr << "Could not start a client thread." << endl;
            closeClientSocket(*clients, clientId, clientSocket);
        }
    }
}
