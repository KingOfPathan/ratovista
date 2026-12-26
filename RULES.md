# Rules for publishing Ratovista

What we keep to when something goes to GitHub, and what to check before each release. Sources read on 2026-12-25, GitHub's own unchanged on 2026-12-26. **Read them again before each public release**, they change. This is a working list, not legal advice.

## Where our declarations are

| Subject | File |
|---|---|
| Licence, no warranty, no liability | [LICENSE](LICENSE) |
| What the program is for, and who is responsible | [README.md](README.md), "Your responsibility" |
| Work of others and their licences, names of others | [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) |
| What is stored and what leaves the server | [PRIVACY.md](PRIVACY.md) |
| Known risks, and how to report a problem | [SECURITY.md](SECURITY.md) |
| Taking part | [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |
| How a version gets out | [PUBLISHING.md](PUBLISHING.md) |

There are no terms of service and no cookie banner: we offer no online service and track nobody.

## GitHub

**Must**, by GitHub's rules:

1. Upload only what we made or may pass on under its licence. ([Terms, D.3](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service))
2. Know that everybody may view and copy a public project, and that GitHub may use it to train AI. Copies made by others stay when we delete ours. (Terms, D.4 and D.5)
3. One free account per person. (Terms, B)
4. No personal data of others, no harmful files, no spam, no misleading statements. ([Acceptable use](https://docs.github.com/en/site-policy/acceptable-use-policies/github-acceptable-use-policies))
5. Build machines only build, test and publish this project. ([Additional products](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features))
6. Do not use foreign names or logos as if we belonged to them. ([Trademarks](https://docs.github.com/en/site-policy/content-removal-policies/github-trademark-policy))
7. Keep to export and sanctions law. ([Trade controls](https://docs.github.com/en/site-policy/other-site-policies/github-and-trade-controls))

**Our own choice**, recommended by GitHub and free for public projects:

- Private reports of security problems, secret scanning with push protection, Dependabot alerts.
- `main` and version tags protected, releases that cannot be changed, a person approves each release.
- Foreign build steps and base images fixed by checksum.

**Cannot be undone:** a public image can never be made private again. ([Packages](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility))

## Licences

- Our code is MIT. Before adding anything made by others: read its licence, keep its notice, add it to THIRD-PARTY-NOTICES.md. No licence means no permission.
- The image contains Debian programs, some under the GPL. Their licence texts stay in the image, and each release has the list of exact versions with the way to their source.
- Pictures, letters and icons count as work too.

## Privacy

- Nothing may be sent to us or to a third party. If that ever changes, it is off until the user turns it on, and PRIVACY.md says so first.
- When the program stores something new about a person, PRIVACY.md changes in the same version.
- Tests, examples and screenshots use made-up names, rates and addresses.

## The TV app

- It asks only for the rights it needs, and the [technical description](docs/technical.md) gives the reason for each.
- It is not made for Google Play, which does not allow apps that update themselves.
- Look up Google's [developer verification](https://developer.android.com/developer-verification) before each release.

## How we write

- Short, plain sentences, understandable without technical knowledge.
- No em dashes and no semicolons in documents, release notes, commit messages and on the GitHub page. Program code and the licence texts of others are exempt. A test checks the documents.

## Before each release

The steps and the bar are in [PUBLISHING.md](PUBLISHING.md). On top of that:

1. All tests are green, also on GitHub, and first in a private project.
2. A checked copy with allowed files only. New texts and pictures are read by eye.
3. No private words in files, history, build logs, image or release files.
4. Every sentence in README, PRIVACY and SECURITY is true for this version. What was not tested is said.
5. THIRD-PARTY-NOTICES is complete. Base images and the Node for Windows are renewed.
6. The sources above are read again, and the dates here and in PRIVACY.md are changed.
7. The owner approves.
