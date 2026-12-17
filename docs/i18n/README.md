# Bilingual documentation

English | [中文](README.zh.md)

Use this guide to check bilingual pages and refresh their translation records.

## The pairing contract

A bilingual page has an English file `foo.md`, a Chinese file `foo.zh.md` and a section record `foo.i18n.yaml`. Keep heading levels, lists, tables, code blocks and language switchers aligned. Review meaning and terminology against the [translation rules](translation-rules.md) and [glossary](terminology.md).

## Optional checks

Run `pnpm run verify-translation-pairing <file>` to check structure and section records. After reviewing both languages, run `pnpm run verify-translation-pairing --write <file>` to refresh the record. Omit the file argument to check the entire repository. Daily link checks and Git hooks do not require translation records.

## Scope and exclusions

The check covers root guides, package READMEs and pages under `docs/`. The [exclusion list](../../scripts/translation-pairing.manifest.json) identifies independently maintained files. Update generated regions through their generators.

## Translation tools

Run `pnpm run verify-translation-prompt` when reviewing the translation prompt. Refer to the [template](translation-prompt.md) and [style samples](style-samples.md) as needed.
