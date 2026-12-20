# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.1] - 2026-12-20

### Changed
- GitHub Releases now include generated notes and a link to the matching npm version.
- Updated the release instructions. The QRIS API is unchanged.

## [2.0.0] - 2026-12-20

### Breaking changes
- Use Node.js 22 or later. Node image rendering now uses Jimp 2.
- Pass a static QRIS payload with a valid checksum and no amount. Conversion rejects dynamic input, duplicate fields, malformed lengths and invalid checksums.
- Pass `nominal` as a positive integer or a string of digits, up to Rp10,000,000. Remove `fee` and `taxtype`. The library rejects those options and payloads with fee or tip fields.
- Use the path returned by `makeFile`. Generated filenames no longer contain merchant names.

### Added
- Inspect merchant fields with `parseQRIS` and handle invalid input with `validateQRIS`.
- Import the dependency-free `@agungjsp/qris-dinamis/core` entry for string operations.
- Render a PNG data URL with `toDataURL` or a Node.js PNG buffer with `toBuffer`.
- Use TypeScript declarations with ES modules or CommonJS.

### Fixed
- Browser builds exclude Node.js file and template code.
- Node.js resolves bundled assets from the installed package and creates missing output directories.
- Conversion preserves unrelated fields and writes a four-digit CRC16 checksum.

## [1.0.7] - 2025-08-03

### Fixed
- **Vite Browser Compatibility**: Resolved "Module 'fs' has been externalized for browser compatibility" error
- **ESM/CommonJS Interop**: Fixed module export/import compatibility between CommonJS and ES modules
- **Node.js Module Aliasing**: Properly configured Vite to handle Node.js built-in modules (fs, path, crypto, stream, util) in browser environments

### Added
- **Vite Configuration**: Added comprehensive `vite.config.js` for optimal browser and Node.js compatibility
- **Development Environment**: Added Vite dev server support with proper module resolution
- **Browser Test Page**: Created `index.html` for testing browser functionality
- **Build Process**: Enhanced build pipeline with proper CommonJS to ESM transformation

### Changed
- **Conditional Module Loading**: Made `fs` module loading conditional based on environment (browser vs Node.js)
- **Enhanced Export System**: Added dual export support for both CommonJS and ESM compatibility
- **Development Dependencies**: Added Vite, buffer polyfill, and Rollup CommonJS plugin as dev dependencies

### Technical Improvements
- Implemented proper browser/Node.js environment detection
- Enhanced module resolution for mixed module systems
- Improved error handling for browser-specific limitations
- Optimized build output for modern web applications

## [1.0.6] - 2024-12-19

### Fixed
- **Base64 Data URL Issue**: Fixed duplicate data URL prefix in base64 output that was causing image loading errors
- Improved documentation for base64 return format to prevent misuse
- Added clear comments about data URL format in base64 mode

### Changed
- Enhanced error messages and documentation for base64 usage
- Better code comments explaining the returned data URL format

## [1.0.5] - 2024-12-18

### Added
- Enhanced browser compatibility
- Security updates and dependency improvements
- Better error handling

## Previous Versions

### [1.0.4] and earlier
- Core QRIS functionality
- Template-based QR code generation
- Base64 and file output options
- Fee calculation support
- Browser and Node.js compatibility 