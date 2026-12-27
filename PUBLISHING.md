# How a version gets published

The way from a change to a public release, and the bar a version has to pass. What we may and may not publish is in [RULES.md](RULES.md).

There are two projects on GitHub: a **private** one to try everything, and the **public** one. A version always goes through the private one first.

## When is it worth a public release?

At least one of these is in it, and written in [CHANGELOG.md](CHANGELOG.md):

- something new that users can see or do
- a fault repaired that users can meet
- a security fix. This does not wait for anything else

Better texts alone go to the public project without a new version.

## Must all be true

One "no" stops the release, whatever the score says.

1. All tests are green on the computer and on GitHub.
2. The very image that is published was installed, restarted, deleted, installed again and restored from a backup by the automatic test.
3. The same version is already published and green in the private project.
4. Data of the last public version works with the new one, and nothing is lost.
5. The search for private words, addresses and keys finds nothing. New texts and pictures were read by eye.
6. Every sentence about what works or was tested is true.
7. No known serious fault in security or in showing the right rates is open.
8. All work of others is listed with its licence.
9. The owner approves the release on GitHub.

## Confidence score

The points were fixed before the first version was scored. Half done is no points.

| What was checked for this version | Points |
|---|---|
| All automatic tests | 20 |
| Ratovista in use on a real NAS. The version before counts, because the new one gets there only after its release | 15 |
| Update from the last public version keeps the data | 10 |
| This TV app on a real TV device | 10 |
| The guides were followed step by step, where that is possible without the device | 10 |
| Windows: unpack, start and update by the automatic test | 8 |
| Second review by somebody else, nothing important left open | 8 |
| Portal at phone and tablet sizes in a browser | 6 |
| Private data: files, pictures and texts read by eye | 5 |
| Windows: downloaded and double-clicked by a person | 4 |
| Portal on a real phone or tablet | 4 |
| **Total** | **100** |

- **Private project: 70 points.**
- **Public project: 90 points**, and all nine points above.

Points that are missing are named in the README under "What was tested".

## Steps

1. **Finish the change.** Tests, guides, [CHANGELOG.md](CHANGELOG.md), PRIVACY.md if something new is stored, and the number in `package.json`. The first number changes when something stops working as before, the second for new things, the third for repairs.
2. **Make the pictures again** if a page looks different, and look at each one.
3. **Check** the list in [RULES.md](RULES.md#before-each-release).
4. **Private project.** Upload a checked copy, wait for green tests, push the tag `v` and the number. The release runs by itself.
5. **Score it** in the table below. Too few points: repair, or wait.
6. **Public project.** The same files, wait for green tests, push the same tag.
7. **The owner presses Approve** on GitHub: Actions, the waiting run, Review deployments. Nobody else does this.
8. **Look at it like a stranger**, without a login: the release page and its files, the image `stable`, the links in the README.
9. **Try the update** on a real installation, with a backup first.

GitHub does the rest: it tests again, builds the image, installs it once more, adds the files to the release and moves `stable` to the new version.

## If something goes wrong

- **Red tests:** nothing was published. Repair and start again at step 1.
- **A published version is bad:** publish a repaired one with the next number. A published version is never changed or replaced. Until then users can type the older number in the install text, and restore the backup they made before the update.
- **Something private got out:** take it down at once, change every password or key concerned, and assume that somebody has a copy.

## Scores

| Version | Date | Points | Missing |
|---|---|---|---|
| 0.4.0 | 2026-12-25 | 92 | Windows double-click by a person (4), real phone or tablet (4). The NAS ran an earlier version |
| 0.4.1 | 2026-12-25 | 77 | The same, and use on a NAS (15), because 0.4.0 came out only hours before. **Below the bar.** The owner decided to release it anyway, because it repairs a fault every new user meets on the first day |
| 0.6.0 | 2026-12-26 | 67 | Use on a NAS (15), because the NAS still ran an older version. TV app 0.2.2 on a real TV (10), there is only a record of 0.2.1. Windows double-click by a person (4), real phone or tablet (4). **Below both bars.** The owner decided to release it anyway: it brings the Test page, which can show from a real installation what is missing here. 0.5.0 was in the private project only |
| 0.7.0 | 2026-12-27 | 92 | Windows double-click by a person (4), real phone or tablet (4). The NAS ran 0.6.0 with one real TV and TV app 0.2.2 |

The TV points of 0.4.0 and 0.4.1 were given without a record of app 0.2.2 on a real TV. Counted as strictly as 0.6.0, both had 10 points less.
