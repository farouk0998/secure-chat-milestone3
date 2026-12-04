#include <iostream>
#include <cerrno>
#include <poll.h>
#include <csignal>
#include <memory>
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

bool receiveFrame(SSL* tls, string& text, bool hidePassword = false, bool silent = false) {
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

    if (silent) return true;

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

int main() {
    std::signal(SIGPIPE, SIG_IGN);
    int clientSocket = socket(AF_INET, SOCK_STREAM, 0);
    if (clientSocket == -1) {
        cerr << "Socket creation failed" << endl;
        return 1;
    }

    sockaddr_in address = {};
    address.sin_family = AF_INET;
    address.sin_port = htons(8080);
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    if (connect(clientSocket, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == -1) {
        cerr << "Connection failed. Start ./server first." << endl;
        close(clientSocket);
        return 1;
    }

    std::unique_ptr<SSL_CTX, decltype(&SSL_CTX_free)> context(
        SSL_CTX_new(TLS_client_method()), SSL_CTX_free);
    if (!context ||
        !SSL_CTX_set_min_proto_version(context.get(), TLS1_2_VERSION) ||
        SSL_CTX_load_verify_locations(context.get(), "tls/server.crt", nullptr) != 1) {
        cerr << "Could not load the trusted TLS certificate." << endl;
        close(clientSocket);
        return 1;
    }

    SSL_CTX_set_verify(context.get(), SSL_VERIFY_PEER, nullptr);
    std::unique_ptr<SSL, decltype(&SSL_free)> tls(SSL_new(context.get()), SSL_free);
    if (!tls ||
        X509_VERIFY_PARAM_set1_ip_asc(SSL_get0_param(tls.get()), "127.0.0.1") != 1 ||
        SSL_set_fd(tls.get(), clientSocket) != 1 || SSL_connect(tls.get()) != 1) {
        cerr << "TLS handshake or certificate verification failed." << endl;
        close(clientSocket);
        return 1;
    }

    cout << "TLS connected: " << SSL_get_version(tls.get()) << endl;
    cout << "Connected. Type LOGIN, LOGOUT, a message, or exit." << endl;
    string message;

    bool signedIn = false;
    bool showPrompt = true;

    while (true) {
        if (showPrompt) {
            cout << "Client: " << std::flush;
            showPrompt = false;
        }

        if (signedIn) {
            pollfd input = {STDIN_FILENO, POLLIN, 0};
            const int ready = poll(&input, 1, 2000);
            if (ready < 0 && errno == EINTR) continue;
            if (ready < 0) break;

            if (ready == 0) {
                string update;
                if (!sendFrame(tls.get(), "/SYNC") ||
                    !receiveFrame(tls.get(), update, false, true)) break;
                if (!update.empty()) {
                    cout << "\nNew message: " << update << endl;
                    showPrompt = true;
                }
                continue;
            }
        }

        if (!readInput("", message)) break;
        showPrompt = true;
        if (message.empty()) continue;
        if (!sendFrame(tls.get(), message) || isExit(message)) break;

        string response;
        if (!receiveFrame(tls.get(), response)) break;

        if (message == "LOGIN" && response == "Enter username:") {
            string username;
            if (!readInput("Username: ", username) ||
                !sendFrame(tls.get(), username) ||
                !receiveFrame(tls.get(), response)) {
                break;
            }
        }

        if (message == "LOGIN" && response == "Enter password:") {
            string password;
            if (!readInput("Password: ", password) ||
                !sendFrame(tls.get(), password) ||
                !receiveFrame(tls.get(), response)) {
                break;
            }
        }

        if (message == "LOGIN" && response == "Login successful") signedIn = true;
        if (message == "LOGOUT" && response == "Logged out") signedIn = false;
        if (isExit(response)) break;
    }

    SSL_shutdown(tls.get());
    close(clientSocket);
    cout << "Connection closed" << endl;
    return 0;
}
