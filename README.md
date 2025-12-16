# VaultX

<p align="center">
  <img src="src-tauri/icons/icon.png" width="128" alt="VaultX Logo">
</p>

<p align="center">
  <strong>Your secrets. Your machine. End of story.</strong>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#installation">Installation</a> •
  <a href="#security">Security</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#license">License</a>
</p>

---

A secure desktop application for password vault management and file encryption, built with **Rust** and **Tauri 2.0**.

## Features

### 🔐 Zero-Knowledge Password Vault

- Store passwords with site, username, and notes
- Search and filter entries instantly
- One-click copy with auto-clear clipboard (configurable timeout)
- Password generator with strength meter
- Auto-lock after inactivity

### 📁 File Encryption

- AES-256-GCM authenticated encryption
- Streaming support for large files (64KB chunks)
- Produces `.vaultx` encrypted files
- Simple encrypt/decrypt workflow

### 🎨 Modern UI

- Dark and light theme support
- Responsive sidebar navigation
- Keyboard-friendly interface
- Security-first, minimal design

### 🛡️ Security Model

| Feature | Implementation |
|---------|----------------|
| Key Derivation | Argon2id (m=64MB, t=3, p=4) |
| Encryption | AES-256-GCM with random nonces |
| Memory Safety | Rust + Zeroize for sensitive data |
| Zero-Knowledge | Password never stored, no recovery |
| Clipboard | Auto-clear after configurable timeout |

## Screenshots

*Coming soon*

## Installation

### Prerequisites

- [Rust](https://rustup.rs/) (latest stable)
- [Node.js](https://nodejs.org/) (v18+)
- [pnpm](https://pnpm.io/)

### Development

```bash
# Clone the repository
git clone https://github.com/shubhamkarande/VaultX.git
cd VaultX

# Install dependencies
pnpm install

# Run in development mode
pnpm tauri dev
```

### Build for Production

```bash
pnpm tauri build
```

**Output locations:**

| Platform | Path |
|----------|------|
| Windows | `src-tauri/target/release/bundle/msi/VaultX_1.0.0_x64_en-US.msi` |
| macOS | `src-tauri/target/release/bundle/dmg/VaultX_1.0.0_x64.dmg` |
| Linux | `src-tauri/target/release/bundle/appimage/VaultX_1.0.0_amd64.AppImage` |

## Tech Stack

| Component | Technology |
|-----------|------------|
| Desktop Framework | [Tauri 2.0](https://tauri.app/) |
| Frontend | React + TypeScript + Vite |
| Styling | Tailwind CSS 4.x |
| Package Manager | pnpm |
| Cryptography | [argon2](https://crates.io/crates/argon2), [aes-gcm](https://crates.io/crates/aes-gcm) |
| Serialization | serde |

## Project Structure

```
VaultX/
├── src/                    # React frontend
│   ├── components/         # UI components
│   ├── hooks/              # Custom React hooks
│   └── services/           # Tauri IPC wrappers
├── src-tauri/              # Rust backend
│   └── src/
│       ├── crypto.rs       # Argon2id + AES-GCM
│       ├── vault.rs        # Vault management
│       ├── file_encrypt.rs # File encryption
│       ├── state.rs        # App state
│       └── commands.rs     # IPC handlers
└── dist/                   # Built frontend
```

## Security

### Threat Model

- ✅ **Protects against**: Local attackers, malware without root access, clipboard sniffing
- ❌ **Does not protect against**: Nation-state actors, hardware keyloggers, compromised OS

### Best Practices

1. Use a strong, unique master password (16+ characters recommended)
2. Lock vault when stepping away (or rely on auto-lock)
3. Keep software updated
4. Backup your `.vaultx` vault file regularly

### Cryptographic Details

- **Key Derivation**: Argon2id with 64MB memory, 3 iterations, 4 parallelism
- **Encryption**: AES-256-GCM with 96-bit random nonces
- **Salt**: 256-bit random per vault
- **Memory**: All sensitive data `Zeroize`d on drop

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

Built with:

- [Tauri](https://tauri.app/) - Desktop app framework
- [RustCrypto](https://github.com/RustCrypto) - Cryptographic implementations
- [React](https://react.dev/) - UI library
- [Tailwind CSS](https://tailwindcss.com/) - Styling

---

<p align="center">
  Made with ❤️ and 🦀
</p>
