# Changelog

## [0.87.0](https://github.com/altertable-ai/data-app/compare/v0.86.0...v0.87.0) (2026-12-30)


### Features

* **react:** explore why a number moved from its widget ([#278](https://github.com/altertable-ai/data-app/issues/278)) ([659322f](https://github.com/altertable-ai/data-app/commit/659322f0b97534e1ff2d23eaefdfc4bb8d1092ea))
* **react:** give widgets a menu with description and SQL ([#276](https://github.com/altertable-ai/data-app/issues/276)) ([d759371](https://github.com/altertable-ai/data-app/commit/d759371dd3de2522baa8da0486aa184b49558f36))
* **react:** join dashboard widgets into rounded panels ([#272](https://github.com/altertable-ai/data-app/issues/272)) ([144007a](https://github.com/altertable-ai/data-app/commit/144007ab8131f04d7d617f99ba1e89b2c7e1b24c))


### Bug Fixes

* make filters, charts, and touch controls reliable in embedded apps ([#275](https://github.com/altertable-ai/data-app/issues/275)) ([8c03c8e](https://github.com/altertable-ai/data-app/commit/8c03c8e1444c9138450c0f52de7fa6844fbf5544))
* **react:** keep calendar popup controls out of page landmarks ([#267](https://github.com/altertable-ai/data-app/issues/267)) ([08b0e6a](https://github.com/altertable-ai/data-app/commit/08b0e6a9734a6e815c2226e66897374dbb4eb1ec))
* **react:** keep every overlay out of page landmarks ([#271](https://github.com/altertable-ai/data-app/issues/271)) ([1d56320](https://github.com/altertable-ai/data-app/commit/1d563200b39ef4882b18b2fcf0961c84808ae8cd))
* **react:** validate calendar ranges before keyboard submission ([#266](https://github.com/altertable-ai/data-app/issues/266)) ([4117581](https://github.com/altertable-ai/data-app/commit/4117581f6b558f964bde02a66a3b2f2211ff072b))

## [0.86.0](https://github.com/altertable-ai/data-app/compare/v0.85.0...v0.86.0) (2026-12-23)


### Features

* **react:** rebuild the date range picker around readable ranges ([#263](https://github.com/altertable-ai/data-app/issues/263)) ([fe223eb](https://github.com/altertable-ai/data-app/commit/fe223eb3bee0f9285fe4b493fcf7e13cb140186e))
* **visualization:** fit busy static charts in one readable image ([#261](https://github.com/altertable-ai/data-app/issues/261)) ([2f1bf27](https://github.com/altertable-ai/data-app/commit/2f1bf275163ea9c67b3c264001c8a9df7915345e))
* **visualization:** show amounts per country with WorldMap, flat or as a globe ([#246](https://github.com/altertable-ai/data-app/issues/246)) ([eca7ba1](https://github.com/altertable-ai/data-app/commit/eca7ba1c9c0ea8bc95f9fe94fbf603adfb0f2f8a))
* **visualization:** smooth chart lines and place value labels clear of them ([#257](https://github.com/altertable-ai/data-app/issues/257)) ([84cd85a](https://github.com/altertable-ai/data-app/commit/84cd85a7706fc540b7a4c09b2480eb68374cd0cb))


### Bug Fixes

* correct filter, date, and chart edge cases while simplifying the SDK ([#260](https://github.com/altertable-ai/data-app/issues/260)) ([7d7d8ab](https://github.com/altertable-ai/data-app/commit/7d7d8abe1d67bfd3fea47d9990a42c5ce60ed891))
* **visualization:** support right-to-left pages in every chart, menu, and tooltip ([#259](https://github.com/altertable-ai/data-app/issues/259)) ([769fe3d](https://github.com/altertable-ai/data-app/commit/769fe3d4474787e951b0987990c113c2e8b444b2))


### Performance Improvements

* **visualization:** load only the charts, menus, and maps a host uses ([#262](https://github.com/altertable-ai/data-app/issues/262)) ([1c318ba](https://github.com/altertable-ai/data-app/commit/1c318ba06bb19b55884182e88ef76fcbcb20915e))

## [0.85.0](https://github.com/altertable-ai/data-app/compare/v0.84.0...v0.85.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* draw data tables that read like the charts beside them ([#244](https://github.com/altertable-ai/data-app/issues/244))
* remove story mode from data apps and embedded hosts ([#239](https://github.com/altertable-ai/data-app/issues/239))
* draw every data app chart with one engine in @altertable/data-app-visualization ([#235](https://github.com/altertable-ai/data-app/issues/235))

### Features

* draw data tables that read like the charts beside them ([#244](https://github.com/altertable-ai/data-app/issues/244)) ([985a4c9](https://github.com/altertable-ai/data-app/commit/985a4c955be2c79ad12ee1b1e759ac5c90d4936b))
* draw every data app chart with one engine in @altertable/data-app-visualization ([#235](https://github.com/altertable-ai/data-app/issues/235)) ([8041bc2](https://github.com/altertable-ai/data-app/commit/8041bc25036d117d6d48b38e7797c7d18eeec2da))
* label daily chart axes by day, with months at the ends and where they change ([#232](https://github.com/altertable-ai/data-app/issues/232)) ([aeda4cf](https://github.com/altertable-ai/data-app/commit/aeda4cf0158b36fcc613f5165b6a5abe6f9cd679))
* lay out data apps for wide screens with more columns and taller charts ([#233](https://github.com/altertable-ai/data-app/issues/233)) ([112d3a5](https://github.com/altertable-ai/data-app/commit/112d3a5889fdd728bc5e9f4698cf05aa60e501fb))
* remove story mode from data apps and embedded hosts ([#239](https://github.com/altertable-ai/data-app/issues/239)) ([21dc138](https://github.com/altertable-ai/data-app/commit/21dc1383cc3c5abb0632f2521e73f54131084ceb))
* show every record along a time or a number with BeeswarmChart ([#240](https://github.com/altertable-ai/data-app/issues/240)) ([d777842](https://github.com/altertable-ai/data-app/commit/d777842aecb5706a57f07256f76459a115a59900))
* **visualization:** add static rendering and signal capture readiness ([#242](https://github.com/altertable-ai/data-app/issues/242)) ([d956831](https://github.com/altertable-ai/data-app/commit/d9568310dc06f3fa9636661a3764fa56d2cc24f7))
* **visualization:** define charts and render from React or JSON ([#245](https://github.com/altertable-ai/data-app/issues/245)) ([f4699a2](https://github.com/altertable-ai/data-app/commit/f4699a2f4cf7e9d7cb9863e4d3cd0803a66f96be))
* **visualization:** draw horizontal bars, grouped series, and JSON tables ([#251](https://github.com/altertable-ai/data-app/issues/251)) ([3633f57](https://github.com/altertable-ai/data-app/commit/3633f572a64e12f80e6713099d953422c90ebe2b))
* **visualization:** render results as HTML and ship JSON Schemas ([#255](https://github.com/altertable-ai/data-app/issues/255)) ([5aebd4b](https://github.com/altertable-ai/data-app/commit/5aebd4be1044e6cc212876dbd823a40f4dda4580))


### Bug Fixes

* measure daily chart axes when results arrive ([#234](https://github.com/altertable-ai/data-app/issues/234)) ([0849519](https://github.com/altertable-ai/data-app/commit/08495191197c38753eef4e88b6be8cdc9b1d5cb6))
* skip chart items with null IDs or labels instead of crashing ([#229](https://github.com/altertable-ai/data-app/issues/229)) ([2dc796c](https://github.com/altertable-ai/data-app/commit/2dc796cc7b71911bc222d3988669e5b898ead4d8))


### Performance Improvements

* **charts:** speed up hover and rendering in dense beeswarms ([#247](https://github.com/altertable-ai/data-app/issues/247)) ([81a09ce](https://github.com/altertable-ai/data-app/commit/81a09ceca3ec2b5e975a9d4bd64e00a080bf6a74))

## [0.84.0](https://github.com/altertable-ai/data-app/compare/v0.83.0...v0.84.0) (2026-12-10)


### ⚠ BREAKING CHANGES

* meet WCAG 2.2 AA in every SDK control, chart, and starter ([#224](https://github.com/altertable-ai/data-app/issues/224))
* make search narrow the page and suggest filter values ([#223](https://github.com/altertable-ai/data-app/issues/223))

### Features

* make search narrow the page and suggest filter values ([#223](https://github.com/altertable-ai/data-app/issues/223)) ([31e971c](https://github.com/altertable-ai/data-app/commit/31e971c491dfdd54dff0c21cd7880c732af66f1a))
* meet WCAG 2.2 AA in every SDK control, chart, and starter ([#224](https://github.com/altertable-ai/data-app/issues/224)) ([4074264](https://github.com/altertable-ai/data-app/commit/40742640eb4221541c2d11580639d5d299bcd5c5))
* sort and filter table columns ([#219](https://github.com/altertable-ai/data-app/issues/219)) ([8360f65](https://github.com/altertable-ai/data-app/commit/8360f6570191e3a7c80244653be39fd3748cfbe1))


### Bug Fixes

* **deps:** patch Vitest mocker and cross-spawn vulnerabilities ([#199](https://github.com/altertable-ai/data-app/issues/199)) ([a7ba9e2](https://github.com/altertable-ai/data-app/commit/a7ba9e23cec601badcfceed617e31e18b96f57e2))
* keep crowded and time-series charts readable on hover ([#202](https://github.com/altertable-ai/data-app/issues/202)) ([c88e8ba](https://github.com/altertable-ai/data-app/commit/c88e8ba8c57b0aff0239c191b156a6c869f480e6))
* keep filter member checks from dating the shown data ([#218](https://github.com/altertable-ai/data-app/issues/218)) ([0b30cbb](https://github.com/altertable-ai/data-app/commit/0b30cbb4486276285448451549cc21882edf8405))
* report the code and time limit of failed operations ([#213](https://github.com/altertable-ai/data-app/issues/213)) ([9fab9bb](https://github.com/altertable-ai/data-app/commit/9fab9bb7c3b860a5dc997854da7bf7d84fd0ce39))
* show a rounded date range's time as "As of", not an age ([#216](https://github.com/altertable-ai/data-app/issues/216)) ([083919d](https://github.com/altertable-ai/data-app/commit/083919d8d68a82b149b0ce5e0401a7128dd3798a))
* skip automatic repair for transient failures ([#214](https://github.com/altertable-ai/data-app/issues/214)) ([45115ff](https://github.com/altertable-ai/data-app/commit/45115ffeee645b175921953ea48cccdcc999b91d))
* soften field focus borders and mark missing number values invalid ([#217](https://github.com/altertable-ai/data-app/issues/217)) ([7dc11d5](https://github.com/altertable-ai/data-app/commit/7dc11d522a80f923f4086eb4a3a8c52f85df485e))


### Performance Improvements

* keep data apps responsive with heavy data ([#201](https://github.com/altertable-ai/data-app/issues/201)) ([251900d](https://github.com/altertable-ai/data-app/commit/251900d9b0b3e0b208df26dc9310f7e9eb8876be))
* measure and budget what every app inherits ([#208](https://github.com/altertable-ai/data-app/issues/208)) ([cbfcedf](https://github.com/altertable-ai/data-app/commit/cbfcedf17aba82fef891114f0a45b8cea4a0ec46))
* show one tooltip per chart instead of one per sample ([#204](https://github.com/altertable-ai/data-app/issues/204)) ([4d09d5e](https://github.com/altertable-ai/data-app/commit/4d09d5e6acf22739a72758ab1e8f6f3a29126de1))

## [0.83.0](https://github.com/altertable-ai/data-app/compare/v0.82.1...v0.83.0) (2026-12-04)


### Features

* declare how old cached query results may be ([#197](https://github.com/altertable-ai/data-app/issues/197)) ([762526d](https://github.com/altertable-ai/data-app/commit/762526dd788efced73c5a34c38937b235a8fdabb))

## [0.82.1](https://github.com/altertable-ai/data-app/compare/v0.82.0...v0.82.1) (2026-12-03)


### Reverts

* parse data app sources without the TypeScript 5 compiler ([#190](https://github.com/altertable-ai/data-app/issues/190)) ([#195](https://github.com/altertable-ai/data-app/issues/195)) ([fb52eb3](https://github.com/altertable-ai/data-app/commit/fb52eb3d28f5db567feefe1be7ba048b744a84eb))

## [0.82.0](https://github.com/altertable-ai/data-app/compare/v0.81.1...v0.82.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* publish the shared runtime as index.js ([#191](https://github.com/altertable-ai/data-app/issues/191))
* declare story findings on views ([#187](https://github.com/altertable-ai/data-app/issues/187))

### Features

* declare story findings on views ([#187](https://github.com/altertable-ai/data-app/issues/187)) ([5756dc8](https://github.com/altertable-ai/data-app/commit/5756dc8cc0b0cee20872d5d1a151b2eb730f912c))
* publish the shared runtime as index.js ([#191](https://github.com/altertable-ai/data-app/issues/191)) ([25de531](https://github.com/altertable-ai/data-app/commit/25de53126ba415d3cd8f24c4b97ca81b640f199d))


### Bug Fixes

* distinguish chart series and reserve silver for Other ([#189](https://github.com/altertable-ai/data-app/issues/189)) ([cf88500](https://github.com/altertable-ai/data-app/commit/cf885008d94a140459252fd1600feafdadbf2b78))
* explain how to fix rejected declarations ([#186](https://github.com/altertable-ai/data-app/issues/186)) ([ec65e9c](https://github.com/altertable-ai/data-app/commit/ec65e9cbc41e651f3fcbd63d8963a9130c46cdd7))
* parse data app sources without the TypeScript 5 compiler ([#190](https://github.com/altertable-ai/data-app/issues/190)) ([7b31998](https://github.com/altertable-ai/data-app/commit/7b319986118e44940c338db8abed1ab77cd83c8e))

## [0.81.1](https://github.com/altertable-ai/data-app/compare/v0.81.0...v0.81.1) (2026-12-01)


### Bug Fixes

* report invalid queries where they are declared ([#183](https://github.com/altertable-ai/data-app/issues/183)) ([0d9899c](https://github.com/altertable-ai/data-app/commit/0d9899cbd9fe25f3a90610cbcf0d7c790e3a3bbc))
* report misplaced DataApp datasets on the dataset ([#184](https://github.com/altertable-ai/data-app/issues/184)) ([d2eafc3](https://github.com/altertable-ai/data-app/commit/d2eafc312938aedb0c239d580788a1089654b91e))


### Performance Improvements

* reduce data app bundle and interaction costs ([#181](https://github.com/altertable-ai/data-app/issues/181)) ([1b56810](https://github.com/altertable-ai/data-app/commit/1b56810d644317757e6fda924321ce8d21c30abd))

## [0.81.0](https://github.com/altertable-ai/data-app/compare/v0.80.0...v0.81.0) (2026-12-01)


### ⚠ BREAKING CHANGES

* refresh whole pages past the host cache and run client queries by ID ([#179](https://github.com/altertable-ai/data-app/issues/179))

### Features

* add a shared runtime for app bundles ([#178](https://github.com/altertable-ai/data-app/issues/178)) ([22ed93e](https://github.com/altertable-ai/data-app/commit/22ed93edbf21a1a7d025d63dfe6193d12c6331d4))
* refresh whole pages past the host cache and run client queries by ID ([#179](https://github.com/altertable-ai/data-app/issues/179)) ([a14fa8b](https://github.com/altertable-ai/data-app/commit/a14fa8b6f6fe6ccfb6825b65fdb93b36155a1281))


### Bug Fixes

* format fractional count metrics ([#176](https://github.com/altertable-ai/data-app/issues/176)) ([7bb26e0](https://github.com/altertable-ai/data-app/commit/7bb26e0f3c5672c47c9801fb6d5f790966e2cc37))

## [0.80.0](https://github.com/altertable-ai/data-app/compare/v0.79.0...v0.80.0) (2026-11-25)


### Features

* add focused widget links and prefix runtime URL keys ([#174](https://github.com/altertable-ai/data-app/issues/174)) ([c6ee0d6](https://github.com/altertable-ai/data-app/commit/c6ee0d6538ed35164ac7df00cf470771ec5dfe54))


### Bug Fixes

* align local query and date range validation ([#170](https://github.com/altertable-ai/data-app/issues/170)) ([b90a862](https://github.com/altertable-ai/data-app/commit/b90a86288a465548e270d18da8b1d226b75d9cb9))
* **reference:** mark optional function parameters with ? ([#173](https://github.com/altertable-ai/data-app/issues/173)) ([35b4116](https://github.com/altertable-ai/data-app/commit/35b4116ffcc1179f6cb98bd2f0ca6bef0fe52f87))

## [0.79.0](https://github.com/altertable-ai/data-app/compare/v0.78.0...v0.79.0) (2026-11-20)


### ⚠ BREAKING CHANGES

* bind every widget to a view and simplify data app authoring ([#168](https://github.com/altertable-ai/data-app/issues/168))

### Features

* bind every widget to a view and simplify data app authoring ([#168](https://github.com/altertable-ai/data-app/issues/168)) ([34b10c1](https://github.com/altertable-ai/data-app/commit/34b10c10e0c5bd5e4866d6c40b82bfc4f76a82d6))
* **react:** show refresh feedback per widget ([#163](https://github.com/altertable-ai/data-app/issues/163)) ([267c69f](https://github.com/altertable-ai/data-app/commit/267c69ff366a78cd5eeaf28416b541a9f82e5710))
* **sdk:** ship versioned data app migrations ([#167](https://github.com/altertable-ai/data-app/issues/167)) ([c931aac](https://github.com/altertable-ai/data-app/commit/c931aac6ea6ef8604f2903a03777b80ca73524f4))


### Bug Fixes

* correct date picker state and local development edge cases ([#166](https://github.com/altertable-ai/data-app/issues/166)) ([721b538](https://github.com/altertable-ai/data-app/commit/721b538ffcab8ffb8a3a7374d0479831d3320238))
* **react:** show primary refresh failures while summaries load ([#164](https://github.com/altertable-ai/data-app/issues/164)) ([f9a8d57](https://github.com/altertable-ai/data-app/commit/f9a8d579b36c6cc3db82f9dd35aa433f19c0a51f))


### Performance Improvements

* **react:** stop chart hover from re-rendering whole charts ([#169](https://github.com/altertable-ai/data-app/issues/169)) ([34135ab](https://github.com/altertable-ai/data-app/commit/34135ab18c3bf7bfbba4b5b986cf868c4d2736a8))

## [0.78.0](https://github.com/altertable-ai/data-app/compare/v0.77.0...v0.78.0) (2026-11-19)


### ⚠ BREAKING CHANGES

* **apps:** unify local setup with shared app declarations ([#159](https://github.com/altertable-ai/data-app/issues/159))
* run embedded page actions from the host ([#151](https://github.com/altertable-ai/data-app/issues/151))

### Features

* improve data app starters and chart exploration ([#162](https://github.com/altertable-ai/data-app/issues/162)) ([c57a557](https://github.com/altertable-ai/data-app/commit/c57a557227b3655c79178cc807115821839ceedc))
* run embedded page actions from the host ([#151](https://github.com/altertable-ai/data-app/issues/151)) ([8e496b8](https://github.com/altertable-ai/data-app/commit/8e496b8f5c9e40cc33c273b05a7cb7d4cd7bb656))
* show horizontal grids by default on Cartesian charts ([#157](https://github.com/altertable-ai/data-app/issues/157)) ([bfd12a7](https://github.com/altertable-ai/data-app/commit/bfd12a7d0481d4a6265f34ad86752b1d1213d719))


### Bug Fixes

* correct comparison math, date range edge cases, and stale docs ([#154](https://github.com/altertable-ai/data-app/issues/154)) ([6ec7c6b](https://github.com/altertable-ai/data-app/commit/6ec7c6bcf282fa2c5872868e09e3ed931a3668f4))
* polish component states, focus rings, and alignment ([#161](https://github.com/altertable-ai/data-app/issues/161)) ([202074e](https://github.com/altertable-ai/data-app/commit/202074e5e3e9f0efef9996b99e63bd14a5b67d75))
* resolve packed manifest dependency before publication ([#158](https://github.com/altertable-ai/data-app/issues/158)) ([75f57eb](https://github.com/altertable-ai/data-app/commit/75f57eb909f97c78311e075283fc509dd3442cb9))
* stacked bar tooltip inspection across sparse hourly data ([#156](https://github.com/altertable-ai/data-app/issues/156)) ([e917ff0](https://github.com/altertable-ai/data-app/commit/e917ff066577a8f8a598753d86bd76755a90bdfd))


### Code Refactoring

* **apps:** unify local setup with shared app declarations ([#159](https://github.com/altertable-ai/data-app/issues/159)) ([dec99a2](https://github.com/altertable-ai/data-app/commit/dec99a2dabc5119a1f7f694377aba7ece4a347ae))

## [0.77.0](https://github.com/altertable-ai/data-app/compare/v0.76.0...v0.77.0) (2026-11-12)


### ⚠ BREAKING CHANGES

* give each widget its own query, loaded near the viewport ([#145](https://github.com/altertable-ai/data-app/issues/145))

### Features

* **charts:** add interactive legend focus ([#148](https://github.com/altertable-ai/data-app/issues/148)) ([a1f40a5](https://github.com/altertable-ai/data-app/commit/a1f40a581c02579e257d9b3f2f3bcf43c5a3ffb1))
* give each widget its own query, loaded near the viewport ([#145](https://github.com/altertable-ai/data-app/issues/145)) ([4f9fcd5](https://github.com/altertable-ai/data-app/commit/4f9fcd5ac72755805bf60de78e45e6cf2c4855a8))

## [0.76.0](https://github.com/altertable-ai/data-app/compare/v0.75.0...v0.76.0) (2026-11-09)


### ⚠ BREAKING CHANGES

* unify date range controls on DateTimeRangePicker ([#142](https://github.com/altertable-ai/data-app/issues/142))
* replace the legacy calendar picker with the shared range picker ([#139](https://github.com/altertable-ai/data-app/issues/139))

### Features

* **charts:** refine hover inspection, link cursors, and add horizontal grids ([#143](https://github.com/altertable-ai/data-app/issues/143)) ([da12066](https://github.com/altertable-ai/data-app/commit/da1206654f774df794b69299140d6698a63369e6))
* **examples:** turn Finding starters into Finding explorations ([#140](https://github.com/altertable-ai/data-app/issues/140)) ([5e4378e](https://github.com/altertable-ai/data-app/commit/5e4378e0b8ba0c8d5a7470e2a16b72153ea486bd))
* unify date range controls on DateTimeRangePicker ([#142](https://github.com/altertable-ai/data-app/issues/142)) ([3846833](https://github.com/altertable-ai/data-app/commit/384683362a2ef934ee43993c36a8be2efab6788e))


### Bug Fixes

* add clipboard-write permission to data app iframe ([#134](https://github.com/altertable-ai/data-app/issues/134)) ([b8f01e3](https://github.com/altertable-ai/data-app/commit/b8f01e3a5dc0d867d219c9408b10e5d5709bfb11))
* **react:** keep picker labels readable when values are long ([#141](https://github.com/altertable-ai/data-app/issues/141)) ([9d72ea3](https://github.com/altertable-ai/data-app/commit/9d72ea3bd2609a97f86d22882bc5a2543d69e60c))
* replace the legacy calendar picker with the shared range picker ([#139](https://github.com/altertable-ai/data-app/issues/139)) ([e966828](https://github.com/altertable-ai/data-app/commit/e96682853fe5b8db59426e36065845d22af43361))

## [0.75.0](https://github.com/altertable-ai/data-app/compare/v0.74.0...v0.75.0) (2026-11-03)


### Features

* add host-controlled external navigation ([#130](https://github.com/altertable-ai/data-app/issues/130)) ([f254243](https://github.com/altertable-ai/data-app/commit/f254243e48b17e0fc32f04a3fe1d0685a4eea113))
* add relative datetime ranges and picker comparisons ([#131](https://github.com/altertable-ai/data-app/issues/131)) ([bdf8a58](https://github.com/altertable-ai/data-app/commit/bdf8a586c843d939fea9fd52cecddfcb5b7fa089))
* **embed:** keep repair feedback consistent through app updates ([#121](https://github.com/altertable-ai/data-app/issues/121)) ([eeb8b32](https://github.com/altertable-ai/data-app/commit/eeb8b323f1d713d196871c8d2e86947694ba5043))


### Bug Fixes

* enforce query row ceiling and preserve routing errors ([#123](https://github.com/altertable-ai/data-app/issues/123)) ([e740c76](https://github.com/altertable-ai/data-app/commit/e740c764b2d804579f5d9841a3982708422eb03f))
* prevent long bar chart category labels from overlapping ([#127](https://github.com/altertable-ai/data-app/issues/127)) ([27f9b89](https://github.com/altertable-ai/data-app/commit/27f9b898580f6d3228f4b6ff87f1d276faf5471a))
* **react:** harden tooltip interactions ([#126](https://github.com/altertable-ai/data-app/issues/126)) ([9f73507](https://github.com/altertable-ai/data-app/commit/9f73507e3ba83653427a2865077d4b2b805c03bb))
* **react:** use a static widget loading label ([#124](https://github.com/altertable-ai/data-app/issues/124)) ([2b51407](https://github.com/altertable-ai/data-app/commit/2b51407dc7c4f993c015d78e86d38e96d819c971))

## [0.74.0](https://github.com/altertable-ai/data-app/compare/v0.73.0...v0.74.0) (2026-10-24)


### Features

* **diagnostics:** report app failures for automatic agent repair ([#115](https://github.com/altertable-ai/data-app/issues/115)) ([c1b13fd](https://github.com/altertable-ai/data-app/commit/c1b13fd969fe436024f86306c230874b68f5e8d7))


### Bug Fixes

* prevent chart axis label clipping and date bar overlap ([#114](https://github.com/altertable-ai/data-app/issues/114)) ([1e4dbc1](https://github.com/altertable-ai/data-app/commit/1e4dbc16b3d2c29f60a07f05f3061657e80dc629))
* **react:** stabilize loading feedback with delayed shimmer labels ([#113](https://github.com/altertable-ai/data-app/issues/113)) ([1877cf5](https://github.com/altertable-ai/data-app/commit/1877cf5f7784959c48521d623013880ee364a8ca))
* **release:** open release PRs as altertable-release[bot] ([#109](https://github.com/altertable-ai/data-app/issues/109)) ([e5fe94b](https://github.com/altertable-ai/data-app/commit/e5fe94bd9525a890deda3a17d6bb9f9637034497))
* **release:** tolerate missing release PR output ([#107](https://github.com/altertable-ai/data-app/issues/107)) ([77e5788](https://github.com/altertable-ai/data-app/commit/77e57889fc101095e9c106e8fe434b01eb00d639))

## [0.73.0](https://github.com/altertable-ai/data-app/compare/v0.72.0...v0.73.0) (2026-10-20)


### Features

* **bun:** add a reusable single-file preview runner ([#104](https://github.com/altertable-ai/data-app/issues/104)) ([c6e0093](https://github.com/altertable-ai/data-app/commit/c6e009361a6381daac4a6bd2d3a11310eae8be32))
* **embed:** support content-sized iframes ([#95](https://github.com/altertable-ai/data-app/issues/95)) ([a93d562](https://github.com/altertable-ai/data-app/commit/a93d5628446c833957f38cb38e29e68383f6e1db))
* **manifest:** add overrideDataAppManifest() to rewrite declarations in source ([#98](https://github.com/altertable-ai/data-app/issues/98)) ([2a00687](https://github.com/altertable-ai/data-app/commit/2a00687d79e502c10782f4ba8e25fd1f6565759e))

## [0.72.0](https://github.com/altertable-ai/data-app/compare/v0.71.0...v0.72.0) (2026-10-19)


### ⚠ BREAKING CHANGES

* **examples:** publish data app starters for CLI scaffolding ([#94](https://github.com/altertable-ai/data-app/issues/94))

### Features

* **examples:** publish data app starters for CLI scaffolding ([#94](https://github.com/altertable-ai/data-app/issues/94)) ([9cbe184](https://github.com/altertable-ai/data-app/commit/9cbe1841849b012c7d63053ae111551d33c05362))
* **manifest:** add static data app manifest extraction ([#93](https://github.com/altertable-ai/data-app/issues/93)) ([8a4ac3a](https://github.com/altertable-ai/data-app/commit/8a4ac3ac5e5cf576c898b1dc6953739da8360d83))

## [0.71.0](https://github.com/altertable-ai/data-app/compare/v0.70.0...v0.71.0) (2026-10-19)


### ⚠ BREAKING CHANGES

* **packages:** create a modular monorepo for Altertable data apps ([#89](https://github.com/altertable-ai/data-app/issues/89))

### Features

* **packages:** create a modular monorepo for Altertable data apps ([#89](https://github.com/altertable-ai/data-app/issues/89)) ([b36c7ea](https://github.com/altertable-ai/data-app/commit/b36c7eaaf6eecaa5fb0ab3c1ae736a7b21639ddf))
* ship a generated, grep-friendly API reference ([#91](https://github.com/altertable-ai/data-app/issues/91)) ([492eac9](https://github.com/altertable-ai/data-app/commit/492eac91cce969b9a086022722106df2cdc32421))

## [0.70.0](https://github.com/altertable-ai/data-app/compare/v0.69.0...v0.70.0) (2026-10-16)


### ⚠ BREAKING CHANGES

* **types:** derive query and facet contracts from declarations ([#85](https://github.com/altertable-ai/data-app/issues/85))
* **types:** catch invalid data app declarations at compile time ([#79](https://github.com/altertable-ai/data-app/issues/79))

### Features

* **exploration:** add typed drill-down actions and scoped detail views ([d952738](https://github.com/altertable-ai/data-app/commit/d952738daea0e0d149eaedc9fc2ba1a0dc7fd33b))
* **types:** catch invalid data app declarations at compile time ([#79](https://github.com/altertable-ai/data-app/issues/79)) ([5ac4224](https://github.com/altertable-ai/data-app/commit/5ac42240f5b85a8de60ae47b252669bda9b6e10f))
* **types:** derive query and facet contracts from declarations ([#85](https://github.com/altertable-ai/data-app/issues/85)) ([bf5dfed](https://github.com/altertable-ai/data-app/commit/bf5dfedcfb3bb40415b20064d2e7baf5d1dc91da))


### Bug Fixes

* **docs:** clarify there is no casing translation in query results ([#86](https://github.com/altertable-ai/data-app/issues/86)) ([d624cda](https://github.com/altertable-ai/data-app/commit/d624cdafaab54a5e50c28e7b51fb46ed0c499cdd))

## [0.69.0](https://github.com/altertable-ai/data-app/compare/v0.68.0...v0.69.0) (2026-10-14)


### ⚠ BREAKING CHANGES

* remove operation output parsers; data is what run returns ([#75](https://github.com/altertable-ai/data-app/issues/75))
* **react:** catch missing filter bindings at compile time ([#67](https://github.com/altertable-ai/data-app/issues/67))
* **react:** unify search, filters, and suggestions ([#66](https://github.com/altertable-ai/data-app/issues/66))
* **react:** remove obsolete host skeleton APIs ([#63](https://github.com/altertable-ai/data-app/issues/63))

### Features

* **dev:** support external app previews with a shared Bun runtime ([#78](https://github.com/altertable-ai/data-app/issues/78)) ([a0af75c](https://github.com/altertable-ai/data-app/commit/a0af75c8134d0af636df67584c309f0b8bcb9fbe))
* **embed:** make bridge and query failures debuggable ([#76](https://github.com/altertable-ai/data-app/issues/76)) ([a3bcf77](https://github.com/altertable-ai/data-app/commit/a3bcf779c1c1287975f29c0c964dbc9585839877))
* **react:** add gradient scroll cues to horizontal tabs ([#73](https://github.com/altertable-ai/data-app/issues/73)) ([446fced](https://github.com/altertable-ai/data-app/commit/446fceda7140616cad19e9be2cd8769c53ec8cb9))
* **react:** unify search, filters, and suggestions ([#66](https://github.com/altertable-ai/data-app/issues/66)) ([5fb5387](https://github.com/altertable-ai/data-app/commit/5fb53877d9d4e1930accbec5b57fe17eed665871))
* remove operation output parsers; data is what run returns ([#75](https://github.com/altertable-ai/data-app/issues/75)) ([4411506](https://github.com/altertable-ai/data-app/commit/44115064d93f27de162c992995ffa807cc123f68))


### Bug Fixes

* **annotations:** restore widget targets, dismissal, and scrolling ([#64](https://github.com/altertable-ai/data-app/issues/64)) ([71d6940](https://github.com/altertable-ai/data-app/commit/71d694043f05a81eafd9fd12ba182a2c2f74f508))
* **charts:** improve inspection, legends, and temporal axes ([#77](https://github.com/altertable-ai/data-app/issues/77)) ([75852ad](https://github.com/altertable-ai/data-app/commit/75852ad429490903d2d04af635d4836173ef9387))
* **charts:** use square corners for stacked bars ([#68](https://github.com/altertable-ai/data-app/issues/68)) ([bb27ab9](https://github.com/altertable-ai/data-app/commit/bb27ab926214c17cb246b4751ed09b1c57e964d2))
* **react:** catch missing filter bindings at compile time ([#67](https://github.com/altertable-ai/data-app/issues/67)) ([cc4d9ed](https://github.com/altertable-ai/data-app/commit/cc4d9edbc3b6706c525fbf6ee24ee20816a35c96))
* **react:** stretch widgets inside grid items ([#71](https://github.com/altertable-ai/data-app/issues/71)) ([b8c5475](https://github.com/altertable-ai/data-app/commit/b8c5475ab59fa7f36ac29ef4a7defe4b20366910))
* use full widget title width and official lakehouse SDK ([#70](https://github.com/altertable-ai/data-app/issues/70)) ([51ae42a](https://github.com/altertable-ai/data-app/commit/51ae42a898a8f623abb9d2efa57c78fbbae5d8ff))
* widen app layouts and wrap grid rows sooner ([#72](https://github.com/altertable-ai/data-app/issues/72)) ([fa9fa19](https://github.com/altertable-ai/data-app/commit/fa9fa19e96dd573e4dcbc9560d6b691ed74db207))


### Code Refactoring

* **react:** remove obsolete host skeleton APIs ([#63](https://github.com/altertable-ai/data-app/issues/63)) ([2fa4efd](https://github.com/altertable-ai/data-app/commit/2fa4efd7e8686ce172785c483d1f84dcecd765d5))

## [0.68.0](https://github.com/altertable-ai/data-app/compare/v0.67.0...v0.68.0) (2026-10-09)


### ⚠ BREAKING CHANGES

* **charts:** apply post-merge review feedback ([#59](https://github.com/altertable-ai/data-app/issues/59))

### Features

* **charts:** add funnel, retention, and journey visualizations ([#57](https://github.com/altertable-ai/data-app/issues/57)) ([48e8e44](https://github.com/altertable-ai/data-app/commit/48e8e44f36cf2a53b21ca6c815581761a29e8ead))


### Bug Fixes

* **charts:** apply post-merge review feedback ([#59](https://github.com/altertable-ai/data-app/issues/59)) ([8789d8e](https://github.com/altertable-ai/data-app/commit/8789d8eb4fdbe74f021f8873723a111c1d7aa93e))
* **worker:** accept any hyphenated preview host label ([#61](https://github.com/altertable-ai/data-app/issues/61)) ([28f0bc2](https://github.com/altertable-ai/data-app/commit/28f0bc2e4412d1e0fd2b1a582469808f9de00f10))

## [0.67.0](https://github.com/altertable-ai/data-app/compare/v0.66.0...v0.67.0) (2026-10-09)


### ⚠ BREAKING CHANGES

* **app:** define portable manifests with a typed query registry ([#55](https://github.com/altertable-ai/data-app/issues/55))
* **filters:** add explicit choice controls and typed predicates

### Features

* **annotations:** send batches with Mod+Enter ([#46](https://github.com/altertable-ai/data-app/issues/46)) ([0e1b941](https://github.com/altertable-ai/data-app/commit/0e1b94106c6870dc85d41fbd8a5a8eaf6e89cb71))
* **app:** define portable manifests with a typed query registry ([#55](https://github.com/altertable-ai/data-app/issues/55)) ([d92b1a2](https://github.com/altertable-ai/data-app/commit/d92b1a29f2b933422b0b0499bd104909ca405e3d))
* **charts:** add composed chart primitives and shared legends ([#52](https://github.com/altertable-ai/data-app/issues/52)) ([5b4fbff](https://github.com/altertable-ai/data-app/commit/5b4fbffca07a3b2a897336cadde54d93b7ed64c7))
* **dev:** enrich the commerce playground and polish demo layout ([#50](https://github.com/altertable-ai/data-app/issues/50)) ([e6b83d2](https://github.com/altertable-ai/data-app/commit/e6b83d234f7b4c280811710d5ed3b574fd6d3951))
* **filters:** add explicit choice controls and typed predicates ([4c950a7](https://github.com/altertable-ai/data-app/commit/4c950a7cd4b0010515996bdbb57f478fe567a72c))


### Bug Fixes

* **annotations:** remove floating editor focus outline ([#48](https://github.com/altertable-ai/data-app/issues/48)) ([b67ce02](https://github.com/altertable-ai/data-app/commit/b67ce02fdc273ac4678ef1f6cb6b545d5da4216e))

## [0.66.0](https://github.com/altertable-ai/data-app/compare/v0.65.0...v0.66.0) (2026-10-07)


### ⚠ BREAKING CHANGES

* **styles:** Public styling variables use the --atbl- namespace instead of --at-. Update custom CSS overrides to the new names.
* **annotations:** Remove the freeform insight footer prop from metric, visualization and table widgets. Use TextContent or TextWidget for narrative; table footer controls remain supported.
* **react:** derive data apps from owned views and bindings ([#41](https://github.com/altertable-ai/data-app/issues/41))
* **react:** add composable charts and responsive widget gallery ([#38](https://github.com/altertable-ai/data-app/issues/38))
* **react:** keep static content visible during loading ([#39](https://github.com/altertable-ai/data-app/issues/39))

### Features

* **annotations:** add screenshot-backed visual feedback ([#42](https://github.com/altertable-ai/data-app/issues/42)) ([c78ee8f](https://github.com/altertable-ai/data-app/commit/c78ee8fb5be9fe208116fd18dc0717800e4f64de))
* **react:** add composable charts and responsive widget gallery ([#38](https://github.com/altertable-ai/data-app/issues/38)) ([6361335](https://github.com/altertable-ai/data-app/commit/63613359cdaa8df215794d29cbe8613015454150))


### Bug Fixes

* **react:** align export UI with toolbar controls ([#34](https://github.com/altertable-ai/data-app/issues/34)) ([73c5638](https://github.com/altertable-ai/data-app/commit/73c5638931767e20db9c1b6e04e790b35673b0a0))
* **react:** increase bottom padding in standalone data apps ([#40](https://github.com/altertable-ai/data-app/issues/40)) ([8bea4f7](https://github.com/altertable-ai/data-app/commit/8bea4f7f32e4f4a9a4f1a169bd6de4edac94f207))


### Code Refactoring

* **react:** derive data apps from owned views and bindings ([#41](https://github.com/altertable-ai/data-app/issues/41)) ([def008a](https://github.com/altertable-ai/data-app/commit/def008a29daae60c75bf28dd48b24e79e8c9a962))
* **react:** keep static content visible during loading ([#39](https://github.com/altertable-ai/data-app/issues/39)) ([c507f29](https://github.com/altertable-ai/data-app/commit/c507f298c1d9cc856de470aecd1645dd1a85ac79))
* **styles:** consolidate authored CSS and styling contracts ([d2bfe8d](https://github.com/altertable-ai/data-app/commit/d2bfe8d922fb693541dc88e6cc750503170a7b8c))

## [0.65.0](https://github.com/altertable-ai/data-app/compare/v0.64.0...v0.65.0) (2026-10-02)


### ⚠ BREAKING CHANGES

* **react:** add built-in CSV exports for analytical data apps ([#32](https://github.com/altertable-ai/data-app/issues/32))

### Features

* **bridge:** centralize postMessage contracts in a typed catalog ([#25](https://github.com/altertable-ai/data-app/issues/25)) ([7cb33a0](https://github.com/altertable-ai/data-app/commit/7cb33a03d2fa58279e42581e498a923c7c2f5ea0))
* **embed:** forward iframe logs to the host logger ([#24](https://github.com/altertable-ai/data-app/issues/24)) ([ee6e61a](https://github.com/altertable-ai/data-app/commit/ee6e61a9fd5d3f69b83b22aa0ade4be963b1da53))
* **react:** add built-in CSV exports for analytical data apps ([#32](https://github.com/altertable-ai/data-app/issues/32)) ([a0f49b8](https://github.com/altertable-ai/data-app/commit/a0f49b8e44584c9f7bd52c1beb85b2e708a577e7))
* **react:** standardize data app layout spacing ([#28](https://github.com/altertable-ai/data-app/issues/28)) ([1f81c95](https://github.com/altertable-ai/data-app/commit/1f81c9541ade3894c254b4cda84d8e802b51db3d)), closes [#27](https://github.com/altertable-ai/data-app/issues/27)


### Bug Fixes

* **embed:** isolate data apps from browser extension errors ([#31](https://github.com/altertable-ai/data-app/issues/31)) ([018e9ab](https://github.com/altertable-ai/data-app/commit/018e9ab46cbcac66e54964c03ccf3ce10053b563))
* **react:** enter browser fullscreen when presenting a story ([#30](https://github.com/altertable-ai/data-app/issues/30)) ([9ee0c2f](https://github.com/altertable-ai/data-app/commit/9ee0c2fd0f6a23300856bd9ea9aeae96ffbdb733))

## [0.64.0](https://github.com/altertable-ai/data-app/compare/v0.63.0...v0.64.0) (2026-10-01)


### Features

* **gallery:** compose gallery with data app components ([#20](https://github.com/altertable-ai/data-app/issues/20)) ([7afa6e2](https://github.com/altertable-ai/data-app/commit/7afa6e272287af7e206168538a8f2f27bce8529f))


### Bug Fixes

* **config:** enforce app authoring contracts through TypeScript ([#23](https://github.com/altertable-ai/data-app/issues/23)) ([2578a07](https://github.com/altertable-ai/data-app/commit/2578a0753cadb9edb5d028da28910a3f7f8a4762))
* **worker:** expose runtimeHtml ([#22](https://github.com/altertable-ai/data-app/issues/22)) ([a730048](https://github.com/altertable-ai/data-app/commit/a730048419b796ca7efc848b4e7df6ed0d6841f8))

## [0.63.0](https://github.com/altertable-ai/data-app/compare/v0.62.0...v0.63.0) (2026-10-01)


### ⚠ BREAKING CHANGES

* **api:** clarify public exports and consumer contracts ([#11](https://github.com/altertable-ai/data-app/issues/11))
* **react:** make style injection explicit for tree-shaking ([#12](https://github.com/altertable-ai/data-app/issues/12))

### Features

* **docs:** add a hosted starter and streamline data app guides ([#15](https://github.com/altertable-ai/data-app/issues/15)) ([ff964c0](https://github.com/altertable-ai/data-app/commit/ff964c02768710a1ac29ee9b96970e07bb580067))
* **react:** add shell style injection with shared widget styles ([#14](https://github.com/altertable-ai/data-app/issues/14)) ([c447cb1](https://github.com/altertable-ai/data-app/commit/c447cb11f6adcb164185a94d78f1698de7590d32))
* **react:** make style injection explicit for tree-shaking ([#12](https://github.com/altertable-ai/data-app/issues/12)) ([c90a2a9](https://github.com/altertable-ai/data-app/commit/c90a2a9d50dfa6b71c928d89acdb05d68a476c8f))


### Bug Fixes

* **ci:** add Markdown linting and link checks to CI ([#16](https://github.com/altertable-ai/data-app/issues/16)) ([0ca623d](https://github.com/altertable-ai/data-app/commit/0ca623dde330a768d304f7320dd82810953c3920))


### Code Refactoring

* **api:** clarify public exports and consumer contracts ([#11](https://github.com/altertable-ai/data-app/issues/11)) ([f4e162f](https://github.com/altertable-ai/data-app/commit/f4e162f03b224f7f468af4f5687b3c873d2a167a))

## [0.62.0](https://github.com/altertable-ai/data-app/compare/v0.61.0...v0.62.0) (2026-10-01)


### ⚠ BREAKING CHANGES

* **embed:** let parent shells own app presentation ([#9](https://github.com/altertable-ai/data-app/issues/9))
* unify iframe bridges and add data app skeleton ([#8](https://github.com/altertable-ai/data-app/issues/8))

### Features

* **client:** support browser-owned operations through SQL bridge ([#10](https://github.com/altertable-ai/data-app/issues/10)) ([6c70ae8](https://github.com/altertable-ai/data-app/commit/6c70ae832059221e19c1ce1e4cade2c74b68d9d4))
* **embed:** let parent shells own app presentation ([#9](https://github.com/altertable-ai/data-app/issues/9)) ([e447e84](https://github.com/altertable-ai/data-app/commit/e447e8471033c94949ac4b63bf7870b4d8936e42))
* unify iframe bridges and add data app skeleton ([#8](https://github.com/altertable-ai/data-app/issues/8)) ([9fe2ea2](https://github.com/altertable-ai/data-app/commit/9fe2ea2f122f769d2766d1357dd019ede1f4d98a))
* **worker:** add Cloudflare Worker deployment asset ([#4](https://github.com/altertable-ai/data-app/issues/4)) ([2b3503a](https://github.com/altertable-ai/data-app/commit/2b3503aea354b98ea665c5f40c79ca5ff74b748c))


### Bug Fixes

* **react:** port widget inspection and picker refinements ([#7](https://github.com/altertable-ai/data-app/issues/7)) ([2975dd5](https://github.com/altertable-ai/data-app/commit/2975dd59b865a6fcdef5dcc8a610743d962fa47c))

## [0.61.0](https://github.com/altertable-ai/data-app/compare/v0.60.0...v0.61.0) (2026-09-30)


### ⚠ BREAKING CHANGES

* **messages:** Hosts, apps, and bootstrap scripts must migrate together to colon-separated message names; unscoped and dot-separated names are no longer recognized.

### Features

* **examples:** port the CLI starter to public package APIs ([4a1d82f](https://github.com/altertable-ai/data-app/commit/4a1d82f1e71c34e0144ab9bef220f26d2231ec44))


### Bug Fixes

* **examples:** refresh built exports before starter checks ([b22552d](https://github.com/altertable-ai/data-app/commit/b22552d263f1dd725f164d4ced553d1016b4d071))
* **release:** keep breaking changes on minor versions before 1.0 ([4c6959a](https://github.com/altertable-ai/data-app/commit/4c6959afe816940772ed8f45c679f9fb8515accb))


### Code Refactoring

* **messages:** standardize scoped protocol names ([9be3ef7](https://github.com/altertable-ai/data-app/commit/9be3ef7e727190234d438f62f91ceb725c3bf6c8))

## [0.60.0](https://github.com/altertable-ai/data-app/compare/v0.59.1...v0.60.0) (2026-09-30)


### Features

* **data-app:** establish the standalone runtime package ([9bf70e7](https://github.com/altertable-ai/data-app/commit/9bf70e7f18ea23d5095931d02a6b75507e6ae424))
* **embed:** publish a standalone bootstrap script ([0774780](https://github.com/altertable-ai/data-app/commit/0774780c51152847dddf7f22a8a2ae9258e5ec63))
* **react:** port shared widgets and typed authoring APIs ([9dc15e6](https://github.com/altertable-ai/data-app/commit/9dc15e6820c849859ad995ff3d9bfd421365206c))


### Bug Fixes

* **ci:** build package before checking public fixtures ([1c29332](https://github.com/altertable-ai/data-app/commit/1c2933230194cf595b92e847dc4519a9d79cc8d8))
* **ci:** preserve the generated release changelog format ([b0ec6cd](https://github.com/altertable-ai/data-app/commit/b0ec6cda94eb9b1daa870a1c1ffbbdf302b3e211))
* **client:** retry failed preview verification safely ([03fc981](https://github.com/altertable-ai/data-app/commit/03fc9819737843fa23cdec3e9ef58fd59c1d9c62))
* **react:** isolate previous data by operation identity ([04c7a08](https://github.com/altertable-ai/data-app/commit/04c7a080d1a2fbb1176f096b8e18c41e6f0dd5c6))
* **server:** bound request bodies while streaming ([fc92cef](https://github.com/altertable-ai/data-app/commit/fc92cef921a4162e79086a2c857db20dcadc2866))
* **server:** observe cancellation before operation startup ([5efa928](https://github.com/altertable-ai/data-app/commit/5efa9289f70a2a131552bf5295d54d1b491fc698))
