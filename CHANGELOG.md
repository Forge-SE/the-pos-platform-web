# Changelog

All notable changes to the POS Platform web app are recorded here. Each production deploy (a push
to `main`) cuts a release automatically: the version is bumped from the
[Conventional Commits](https://www.conventionalcommits.org/) merged since the
previous release, and the notes below are also published as a GitHub Release.
See "Releases and versioning" in the README.

<!-- releases -->

## [0.5.0](https://github.com/Forge-SE/the-pos-platform-web/compare/v0.4.0...v0.5.0) (2026-12-26)

### Features

- release v0.5.0 to production (#94) ([be8d6c1](https://github.com/Forge-SE/the-pos-platform-web/commit/be8d6c18b5ca5dc66ea9524c85e604c89496ed4f))

## [0.4.0](https://github.com/Forge-SE/the-pos-platform-web/compare/v0.3.0...v0.4.0) (2026-12-23)

### Features

- release v0.4.0 to production (#71) ([4aaa667](https://github.com/Forge-SE/the-pos-platform-web/commit/4aaa667cbb87b151aabca3ad58c7a37e0d01ec2c))

## [0.3.0](https://github.com/Forge-SE/the-pos-platform-web/compare/v0.2.0...v0.3.0) (2026-12-10)

### Features

- **cache:** local-first reads, newest-version orders, clear on sign-out ([663527b](https://github.com/Forge-SE/the-pos-platform-web/commit/663527b933656768edc7d534b6f1a2aadb876676))
- **auth:** sign in offline with a PIN on tills used before ([3aa7ad8](https://github.com/Forge-SE/the-pos-platform-web/commit/3aa7ad88f99c9841bf5a1cbc03c4823a95f0380e))
- **offline:** send the till's offline total and show price differences ([55daf40](https://github.com/Forge-SE/the-pos-platform-web/commit/55daf40b1b9e19fbcd44500858d2ae1cae2f1b10))
- **inventory:** count stock at shift open and close, with usage report ([af307db](https://github.com/Forge-SE/the-pos-platform-web/commit/af307db6c39eca7aab4cdc9c7f9b87f6eb0e37f0))
- **analytics:** add PostHog product analytics to the web app ([9fd8bd7](https://github.com/Forge-SE/the-pos-platform-web/commit/9fd8bd7cb7c1e790d91796e81661413209b599d3))
- **analytics:** report browser errors to PostHog with source maps ([7f1076b](https://github.com/Forge-SE/the-pos-platform-web/commit/7f1076bdf35ce860a5fa58dbbe6e1d95e7b2f2a4))
- **analytics:** add masked, bandwidth-aware PostHog session replay (#47) ([ac41105](https://github.com/Forge-SE/the-pos-platform-web/commit/ac4110502a94f18ca50cccce392cd8312abbf2dc))
- **posthog:** name key button clicks and add offline kill switches (#48) ([97cee10](https://github.com/Forge-SE/the-pos-platform-web/commit/97cee10e4180af76b6cc8b1833a82c83159c94fc))
- **guest-ordering:** add the QR menu, cart, table tab and payment pages (#49) ([8dd57d2](https://github.com/Forge-SE/the-pos-platform-web/commit/8dd57d2424f55d33b32449de3ccbb3852f3c6a2a))
- **guest-ordering:** ask guests their name, slide to pay, cover photo ([8fb0853](https://github.com/Forge-SE/the-pos-platform-web/commit/8fb0853ea54999a5efe721efdffa562e85d1037f))
- **qr-ordering:** staff screens for QR settings, codes, and the floor ([dea351b](https://github.com/Forge-SE/the-pos-platform-web/commit/dea351b13913fa0d2797d7621b169e208044bf64))
- **guest:** order with just a name instead of a texted code ([cc00db5](https://github.com/Forge-SE/the-pos-platform-web/commit/cc00db5d01ca23415586ddbd8576b0fb2f694bb1))

### Fixes

- **orders:** reuse idempotency keys on retry and show cached menu first ([dbd5bb5](https://github.com/Forge-SE/the-pos-platform-web/commit/dbd5bb58ac34062d84604696a1e62982f29fdfed))
- **guest-ordering:** drop the scan-the-QR-code notice from the guest menu ([74a1a85](https://github.com/Forge-SE/the-pos-platform-web/commit/74a1a858053dd1285f2356a1ef552065428c73a7))
- **pwa:** load pages network-first so a deploy shows up straight away ([a0629a4](https://github.com/Forge-SE/the-pos-platform-web/commit/a0629a43a192beea2e19bd642f06689727570d01))

### Other changes

- review caching layers and plan local-first reads ([3c59099](https://github.com/Forge-SE/the-pos-platform-web/commit/3c59099b7489d440e337642108098741278ea7ef))
- format caching review ([9a276e3](https://github.com/Forge-SE/the-pos-platform-web/commit/9a276e36dffc0f7c96b4a3261fcc981fd68a911f))

## 0.2.0 (2026-11-29)

### Features

- **staff:** edit individual staff permissions from the Staff page ([57ee21d](https://github.com/Forge-SE/the-pos-platform-web/commit/57ee21d0863dedc50fce8577491106f2465e3dba))
- **layout:** show the app version in the profile menus ([6916954](https://github.com/Forge-SE/the-pos-platform-web/commit/69169545deb6739ebb976d433ef6d5189ba56f2b))

### Fixes

- **menu:** keep item photos inside their column on mobile ([379a828](https://github.com/Forge-SE/the-pos-platform-web/commit/379a82848315fbb90de44463f007398704347e07))
- **staff:** name permission switches and tighten locked-sheet copy ([ef5e5e4](https://github.com/Forge-SE/the-pos-platform-web/commit/ef5e5e446b39940474e263402306cee0dc45d5d9))
- **release:** drop the shebang so Windows checkouts parse the script ([7607401](https://github.com/Forge-SE/the-pos-platform-web/commit/760740164d55d78b43095684a93e66211bc9f86f))

### Other changes

- **release:** cut a versioned release on every production deploy ([d115104](https://github.com/Forge-SE/the-pos-platform-web/commit/d11510445eb96eb9d515e94264b32e973eecc4ef))

## 0.1.0 (2026-11-28) — baseline

Everything that was in production before automated releases began.

### Features

- initial commit ([bbc5b6d](https://github.com/Forge-SE/the-pos-platform-web/commit/bbc5b6d05652bd5c08a45c485837f113da6cd6ac))
- **orders:** MoMo one-time code step and retry from order cards ([77458c1](https://github.com/Forge-SE/the-pos-platform-web/commit/77458c16171b804b12aea083b954c9250d3b4324))

### Other changes

- init:project sacffold ([6b2f2f8](https://github.com/Forge-SE/the-pos-platform-web/commit/6b2f2f812ae0971b38a1314a6e4befe1680031bf))
- Update core platform frontend strcuture ([1df8fa6](https://github.com/Forge-SE/the-pos-platform-web/commit/1df8fa625e2607157b6ba9e519461ee7162200ce))
- **deps:** bump the npm-minor-and-patch group with 2 updates ([e9cef7a](https://github.com/Forge-SE/the-pos-platform-web/commit/e9cef7a5861be1a5e25fcb88630d3d0488c7c8ca))
- Format ([abc6f8a](https://github.com/Forge-SE/the-pos-platform-web/commit/abc6f8abe657258576b53cc5d5cba09239a0f906))
- Implement UI for menu and staff management ([c41857a](https://github.com/Forge-SE/the-pos-platform-web/commit/c41857a5d459b3619db0b7eecf5a5d6f07e007cd))
- Implement analytics ([c7f6110](https://github.com/Forge-SE/the-pos-platform-web/commit/c7f61102707ed9f7ddcc83236eeb8a13f96be05f))
- Enhance onboarding and management features ([113776b](https://github.com/Forge-SE/the-pos-platform-web/commit/113776b69df793a2981fd06a1b66b824d8ec3f10))
- Format ([0215480](https://github.com/Forge-SE/the-pos-platform-web/commit/0215480b616b0064cae0e0e67b6afd58c558035d))
- Lint errors ([d1ba8e9](https://github.com/Forge-SE/the-pos-platform-web/commit/d1ba8e9c90849323f24b27967907c6415fef4046))
- Update ([34fa867](https://github.com/Forge-SE/the-pos-platform-web/commit/34fa867bec7840adfc15756569756d8ecebf5b11))
- Setup PWA for installation and PWA features ([8998909](https://github.com/Forge-SE/the-pos-platform-web/commit/89989091f0e1d8df03fe47f1ce3afe6717dfe4f5))
- Setup decoupled deploys: Vercel staging + shared Railway prod (web) ([2a3310c](https://github.com/Forge-SE/the-pos-platform-web/commit/2a3310c385b6e83629bb1f40f3587a012181c967))
- Matrix validate + deploy jobs for web CI/CD ([5cfc92d](https://github.com/Forge-SE/the-pos-platform-web/commit/5cfc92d049bc9928fb39a472a9d4de224e4c8c00))
- Keep POS and Ops sidebars fixed while content scrolls ([7393da8](https://github.com/Forge-SE/the-pos-platform-web/commit/7393da8ef2fa02b3ccaea897577798e568dcbc96))
- Pin sidebar headers and footers around hidden-scrollbar menus ([fd303f1](https://github.com/Forge-SE/the-pos-platform-web/commit/fd303f1ef8ff1e14b907451e1acd062d6fc6157a))
- Implement date range filter on performance queries ([2ecaf58](https://github.com/Forge-SE/the-pos-platform-web/commit/2ecaf5898be8e4d5bac04251b114441c358aee2a))
- Format ([1eec770](https://github.com/Forge-SE/the-pos-platform-web/commit/1eec770b9e530e99b902cfc28aeb14906adbd28a))
- Enforce LF line endings ([7f5b43a](https://github.com/Forge-SE/the-pos-platform-web/commit/7f5b43a45b1e05f2f7c8dbf61fe8ad37249471df))
- Update VERCEL CLI ([08a133b](https://github.com/Forge-SE/the-pos-platform-web/commit/08a133b0b0c15ea9325e62b00510a5513ffac813))
- Implement full screen view , receipt print functionality and category management ([ca60568](https://github.com/Forge-SE/the-pos-platform-web/commit/ca60568710431a035c3bce2563e68a3f1bcc5a9d))
- Format ([3999917](https://github.com/Forge-SE/the-pos-platform-web/commit/39999179c85e6999fb53c67a2a37286937a47ec0))
- Fix lint errors in order and overview views ([b06154e](https://github.com/Forge-SE/the-pos-platform-web/commit/b06154ea4f1393589f4ba2702fda16ee3763ba40))
- Implement digital receipts view ([ac9d8c9](https://github.com/Forge-SE/the-pos-platform-web/commit/ac9d8c98ce6df668b0d131c20bd9e232d6908989))
- Implement taxes , discounts,minor bug fixes, and refactor auth ([183a6d1](https://github.com/Forge-SE/the-pos-platform-web/commit/183a6d1b91817af3e213f952b29d6d42490c3554))
- CI fix ([a05af08](https://github.com/Forge-SE/the-pos-platform-web/commit/a05af08dd9ee40f6e42397dbd0a64a6aa6368a36))
- Fix shift banner flicker and remove connection notice ([bb065bb](https://github.com/Forge-SE/the-pos-platform-web/commit/bb065bb6da2173824a7b378b40a46a5c2c83595b))
- Fix live orders build dependency ([e8bde08](https://github.com/Forge-SE/the-pos-platform-web/commit/e8bde082852c364695fedb3239ec84c11426a111))
- Add centered branded loading states ([3e5ecdd](https://github.com/Forge-SE/the-pos-platform-web/commit/3e5ecdd5ecb3e185005db42ddc75c9fffae980a7))
- Remove unavailable error-state dependency ([b4ac4d6](https://github.com/Forge-SE/the-pos-platform-web/commit/b4ac4d6ebe25bbd0d190806702619792a3fb90ac))
- Commit CI fix ([0aa8cf1](https://github.com/Forge-SE/the-pos-platform-web/commit/0aa8cf136a1128ea9ce4fb3fd9149660554f4951))
- Update ([f63a193](https://github.com/Forge-SE/the-pos-platform-web/commit/f63a19391e92c63afafae252ec8870338c71f004))
- Add meal preparation estimates and simplify meal cards ([7fd5f1f](https://github.com/Forge-SE/the-pos-platform-web/commit/7fd5f1f09902b99836bd29673d6e21d5490ecfb8))
- Give the till a shared table, inventory, and a notification bell. ([b23d033](https://github.com/Forge-SE/the-pos-platform-web/commit/b23d0334926e0535f1e113ec164406280b447e29))
- format ([4b871b6](https://github.com/Forge-SE/the-pos-platform-web/commit/4b871b6e900a67da67a1ccfe1e46e16f0fda5284))
- Updates ([c18e195](https://github.com/Forge-SE/the-pos-platform-web/commit/c18e195711b5df2445fa76272708b61c646deb82))
- Format ([66197c4](https://github.com/Forge-SE/the-pos-platform-web/commit/66197c4422f53f5316a6cfba0b1fc45d58e0b1eb))
- Fix lint errors in operations and offline UI ([be004e3](https://github.com/Forge-SE/the-pos-platform-web/commit/be004e35c69ccd1491658e45de3a6a416d979d73))
- Fix Paystack select test and link button semantics ([687fabc](https://github.com/Forge-SE/the-pos-platform-web/commit/687fabcd4f22041680608f886040a2150d535188))
- Add French language settings and translate core POS views ([8aea989](https://github.com/Forge-SE/the-pos-platform-web/commit/8aea989281a48ab965814f91057790e29644645b))
- Display persisted ticket numbers throughout the POS ([e464ef6](https://github.com/Forge-SE/the-pos-platform-web/commit/e464ef68687a801f91ce7dd4727d985ad550889a))
- Improve mobile workspace with flat lists and full-page settings ([fdfef42](https://github.com/Forge-SE/the-pos-platform-web/commit/fdfef422a04e0ec0fc2ba9c14a6258680b15a6ad))
- Load mobile flat lists automatically near the scroll boundary ([3812d85](https://github.com/Forge-SE/the-pos-platform-web/commit/3812d85795a965c20232f1384a3db31c39971529))
- Improve mobile sign-in profile layout ([4b67efc](https://github.com/Forge-SE/the-pos-platform-web/commit/4b67efc296422bf1da780b697c7c54fac0908111))
- **cashier:** improve the cashier experience ([e085333](https://github.com/Forge-SE/the-pos-platform-web/commit/e085333c085f80d3d1365374fe92f91d501765d6))
- Fix cashier menu refresh and inventory editing feedback ([c93b2d9](https://github.com/Forge-SE/the-pos-platform-web/commit/c93b2d9faf0ddea5b0cd70f892a9f19830d3e6b6))
- Update ([26a68f4](https://github.com/Forge-SE/the-pos-platform-web/commit/26a68f44757d807ead145ccbcd009210024d6264))
- format ([d2e231d](https://github.com/Forge-SE/the-pos-platform-web/commit/d2e231d5457e64066a03bd6ae2d3e4fd8f77fab8))
- Fix Vercel routing for ops pages ([8484e71](https://github.com/Forge-SE/the-pos-platform-web/commit/8484e7153cfd8138b0c3d974b21edafe0ac02205))
- Publish Ovaal email banner and social icon assets ([d33beca](https://github.com/Forge-SE/the-pos-platform-web/commit/d33beca8c555044c2e48c94d8b4ec0c377d91dc2))
- Add Phone voice settings for cloning the agent's voice ([ba581f0](https://github.com/Forge-SE/the-pos-platform-web/commit/ba581f0e3ddac5d1c7792d9324c618fa12a6645b))
- Add ops control for the phone agent's restricted login ([6e9feee](https://github.com/Forge-SE/the-pos-platform-web/commit/6e9feee8672c0830afecc37aa61cc55add7f4ade))
- Optimize the app for low-bandwidth connections ([995b3b2](https://github.com/Forge-SE/the-pos-platform-web/commit/995b3b26cb368d146371bc2c3d82b38be9389cf4))
- Review partner applications in ops before creating a restaurant. ([5ae7c7a](https://github.com/Forge-SE/the-pos-platform-web/commit/5ae7c7a385f19d4c8c9cfdf096b363e07d9c70cd))
- Format ([7050d20](https://github.com/Forge-SE/the-pos-platform-web/commit/7050d20ebc76739de926a4acb4705523ed11e441))
- Let people choose their own PIN after one is set for them. ([9865359](https://github.com/Forge-SE/the-pos-platform-web/commit/986535985a3b4fc3b754580e110fc4bced92f317))
