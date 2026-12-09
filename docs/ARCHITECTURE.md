# NEST CNC architecture

## Product layers
1. Application shell: navigation, workspace context, dashboard.
2. Local CAD layer: browser file input, parser, geometry model, Web Workers, preview, nesting and export.
3. Cloud business layer: authentication, workspace, customers, quotes, orders, materials metadata, operational analytics.
4. Billing layer: subscription and entitlements (later phase).

## Trust boundary
CAD files are untrusted local inputs. Parse defensively, enforce file and entity limits, and keep computation in a worker. Cloud endpoints accept typed business metadata only. Do not upload CAD source content or derived geometry.

## Integration strategy
The geometry engine is injected through a stable adapter interface. Avoid rewriting the proven geometry core during the UI rebuild. Before integration, verify its license, API surface, test coverage, worker compatibility, and input/output units.
