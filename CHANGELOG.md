# Changelog

## 0.2.0 - Scoped Preview

- Fix Git formatting in single-file VS Code windows while preserving explicit workspace restrictions.
- Replace raw parser exception messages with source-free error codes and line numbers.
- Normalize complete declaration modifier prefixes and trait-use/member separation.
- Add source-free soft line-length diagnostics without forced wrapping.
- Expand PHP 7.4-8.3 parser fixtures, real-project read-only checks, benchmarks and isolated VSIX installation tests.
- Keep unsupported syntax and structural rewrites explicit; this is not complete PSR-12 certification.

## 0.1.0 - Development Preview

- Independent PHP parser-backed formatting core and bounded Git buffer scope.
- Document/selection providers, cancellable background workers, save integration and commands.
- Not a complete PSR-12 implementation; see README and docs/PSR12.md.
