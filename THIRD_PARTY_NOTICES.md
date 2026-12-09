# Third-party notices

NEST CNC integrates the Nestbolt v0.2.0 Rust/WebAssembly engine. Its original project is MIT-licensed and includes/depends on the following separately licensed components:

| Component | Pinned version | License | Source |
|---|---|---|---|
| Nestbolt | v0.2.0, `1c2a354ce6279005bf544276b306207e8ae1c18f` | MIT | https://github.com/skulitom/Nestbolt/tree/v0.2.0 |
| Sparrow | `73c02f651c60c624d934478b5cb5ced20e8f2ade` | MIT | https://github.com/JeroenGar/sparrow |
| jagua-rs | 2.0.0 | MPL-2.0 | https://github.com/JeroenGar/jagua-rs |
| clipper2-rust | 1.2.0 | BSL-1.0 | https://github.com/larsbrubaker/clipper2-rust |

Full license texts are included in [third-party-licenses/](../tree/main/third-party-licenses). The build also copies the upstream Nestbolt `THIRD_PARTY_NOTICES` inventory into the served engine assets.

Nestbolt's `nestbolt-core` uses jagua-rs as an unmodified dependency and clipper2-rust for polygon operations. Preserve the corresponding license and source notices in any redistribution of the generated WebAssembly engine. When distributing the MPL-covered executable, provide access to the corresponding upstream source form at the pinned revision.

This notice is an attribution inventory, not legal advice. Review all transitive dependency notices again before commercial redistribution or upgrading the engine.
