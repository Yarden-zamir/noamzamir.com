// Written by `kitshn types`. Run it again after a change; do not edit it.
// It holds names only, never a secret or a value. Keep it out of a public repo if its names are private.
declare module "kitshn" {
  /**
   * The `kitshn` module of `kitshn.recipe.ts` (K-801): the recipe constructors and their types. It has no imports, so
   * the CLI serves it as one in-memory module when it runs a recipe (K-803), and its `.d.ts` stands alone in the
   * `kitshn-env.d.ts` that `kitshn types` writes. The CLI checks the compiled JSON again with the schema of
   * `src/v3/recipe.ts`, so this file shapes values and leaves the rules to that schema.
   */
  /** What kitshn passes to a recipe function: where the app lives. The recipe declares what the app is. */
  export interface Inputs {
      /** The main zone of this kitshn, such as `example.com`. `kitshn try` passes `localhost`. */
      readonly zone: Lowercase<string>;
      /** The main zone, then the further zones that an app address may use (K-817). */
      readonly zones: readonly Lowercase<string>[];
      readonly repo: {
          readonly owner: string;
          /** The GitHub spelling, which may hold capitals. */
          readonly name: string;
          /** `name` as one DNS label: lowercase, other characters as `-`. */
          readonly slug: Lowercase<string>;
      };
  }
  /**
   * The facts of one kitshn, which `kitshn types --server` adds to `kitshn-env.d.ts`: its Room and Member names, the
   * keys of its stores, its plugin configs and the services of the local `compose.yaml`. Empty, every name is a string.
   */
  export interface KitshnFacts {
  }
  type Fact<K extends string, Fallback> = KitshnFacts extends {
      readonly [P in K]: infer T;
  } ? T : Fallback;
  /** A Room name of this kitshn; any other name asks the Owner to create that Room. */
  export type RoomName = Fact<"rooms", never> | (string & {});
  /** A named Member of this kitshn; an unknown name is skipped on the first deploy. */
  export type MemberName = Fact<"members", never> | (string & {});
  type SecretStores = Fact<"secretStores", {
      readonly [store: string]: string;
  }>;
  type ValueStores = Fact<"valueStores", {
      readonly [store: string]: string;
  }>;
  type PluginConfigs = Fact<"plugins", {}>;
  /** A service of `compose.yaml`. */
  export type ComposeService = Fact<"services", string>;
  /** `name` of a GitHub repo as one DNS label. */
  export const repoSlug: (name: string) => Lowercase<string>;
  const ENV: unique symbol;
  interface EnvCommon<Store extends string, Key extends string> {
      readonly description?: string;
      /** The app deploys without it. */
      readonly optional?: boolean;
      /** A store card that gives the key, instead of the stores that the map binds to the app. */
      readonly from?: Store;
      /** The key in that store, when it differs from the env key. */
      readonly key?: Key;
  }
  /** A key of the env of an app: made by `secret.*` or `value.*`. */
  export interface EnvEntry {
      readonly [ENV]: Readonly<Record<string, unknown>>;
  }
  type StoreKey<Stores, S> = S extends keyof Stores ? Stores[S] & string : string;
  /** Encrypted secrets of a card. A secret has no default and no preview value, so none lands in a recipe. */
  export const secret: {
      string: <S extends keyof SecretStores & string = never>(options?: EnvCommon<S, StoreKey<SecretStores, S>> & {
          readonly minLength?: number;
          readonly pattern?: string;
          /** `false`: previews never get it. `"override"`: previews get only its `preview:<KEY>` value. */
          readonly preview?: boolean | "override";
      }) => EnvEntry;
  };
  type ValueOptions<T, S extends string> = EnvCommon<S, StoreKey<ValueStores, S>> & {
      readonly default?: T;
      /** `false`: previews never get it. A value: previews get that value. */
      readonly preview?: boolean | T;
  };
  /** Typed plain values of a card, with a default and a preview value. */
  export const value: {
      string: <S extends keyof ValueStores & string = never>(options?: ValueOptions<string, S> & {
          readonly pattern?: string;
          readonly minLength?: number;
          readonly maxLength?: number;
      }) => EnvEntry;
      int: <S extends keyof ValueStores & string = never>(options?: ValueOptions<number, S> & {
          readonly min?: number;
          readonly max?: number;
      }) => EnvEntry;
      bool: <S extends keyof ValueStores & string = never>(options?: ValueOptions<boolean, S>) => EnvEntry;
      oneOf: <const V extends readonly [string, ...string[]], S extends keyof ValueStores & string = never>(values: V, options?: ValueOptions<V[number], S>) => EnvEntry;
      url: <S extends keyof ValueStores & string = never>(options?: ValueOptions<string, S>) => EnvEntry;
  };
  /** The env of an app: secrets, values, and plain strings, which go to the app as constants. */
  export type Env = {
      readonly [key: string]: EnvEntry | string;
  };
  /**
   * A param of an Action inside `run`. It turns into `{name}` in a string, and the type refuses math and comparisons on
   * it: kitshn fills the value when a caller runs the Action, never when the recipe runs.
   */
  export interface Slot<T> {
      readonly [Symbol.toPrimitive]: (hint: string) => string;
      toString(): string;
      /** Only the type uses it. */
      readonly __value?: T;
  }
  const PARAM: unique symbol;
  export interface Param<T> {
      readonly [PARAM]: Readonly<Record<string, unknown>>;
      readonly __value?: T;
  }
  /** The params of an Action, which a caller fills. */
  export const param: {
      /** An integer from `min` to `max`. */
      int: (options: {
          readonly min: number;
          readonly max: number;
      }) => Param<number>;
      /** One of a list of words. */
      oneOf: <const V extends readonly [string, ...string[]]>(values: V) => Param<V[number]>;
      /** A text that matches `pattern` in full and never starts with `-`. `maxLength` defaults to 256. */
      string: (options: {
          readonly pattern: string;
          readonly maxLength?: number;
      }) => Param<string>;
  };
  const ACTION: unique symbol;
  export interface Action {
      readonly [ACTION]: Readonly<Record<string, unknown>>;
  }
  type Slots<P> = {
      readonly [K in keyof P]: P[K] extends Param<infer T> ? Slot<T> : never;
  };
  type ActionCommon = Pick<RecipeAction, "title" | "level" | "hidden" | "schedule" | "notify" | "concurrency">;
  /** A command Action: it runs on the machine of its card. */
  export interface CommandActionOptions<P> extends ActionCommon {
      readonly kind?: "command";
      /** The Compose service that runs it (compose apps only); without it, it runs on the host of the machine. */
      readonly service?: ComposeService;
      readonly params?: P;
      readonly run: (params: Slots<P>) => readonly string[];
      /**
       * What else starts it as a Job of the deployer: `login` when the daemon of its machine starts, `wake` each time the
       * machine connects again, `webhook` a POST with the token of `actions.webhook_token`. A triggered Action takes no params.
       */
      readonly trigger?: "login" | "wake" | "webhook";
      /** Stop the program after this long (1 s to 1 day). */
      readonly timeoutMs?: number;
      /** The folder that a host Action runs in. */
      readonly cwd?: string;
      /** Store cards whose keys the process gets as variables. */
      readonly secrets?: readonly string[];
  }
  /**
   * An `http` Action: the Worker calls an HTTPS URL itself, so it needs no machine and fits any card. Headers and body
   * may hold `{secret:KEY}` and `{value:KEY}` of the card, which kitshn fills at each run and never logs; the URL never
   * holds one.
   */
  export interface HttpActionOptions extends ActionCommon {
      readonly kind: "http";
      /** https on a public name, with no credentials and no fragment. */
      readonly url: string;
      /** Default `GET`. */
      readonly method?: "GET" | "POST" | "HEAD";
      /** Up to 16 headers, such as `{ authorization: "Bearer {secret:API_TOKEN}" }`. */
      readonly headers?: Readonly<Record<string, string>>;
      /** POST only, at most 64 KiB. */
      readonly body?: string;
      /** The status codes that pass. Default 200 to 299. */
      readonly expectStatus?: number | readonly number[];
      /** A dotted path into the JSON answer, and the value that it must hold, such as `{ path: "result.status", equals: "active" }`. */
      readonly expectJsonPath?: {
          readonly path: string;
          readonly equals: string | number | boolean;
      };
      /** Only `webhook`: an http Action runs on no machine. */
      readonly trigger?: "webhook";
      /** End the call after this long (1 s to 30 s, default 15 s). */
      readonly timeoutMs?: number;
  }
  /**
   * A named Action of a card, which callers run with `kitshn do` (`action.<name>`). A command Action: `run` gets a slot
   * per param and returns the argv. An `http` Action (`kind: "http"`): the Worker calls `url`. With `schedule`, kitshn
   * also runs it on that 5-field UTC cron, as the Member who deployed it.
   */
  export function action(options: HttpActionOptions): Action;
  export function action<const P extends {
      readonly [name: string]: Param<unknown>;
  } = {}>(options: CommandActionOptions<P>): Action;
  /** A JSON value, as `JSON.parse` returns it. */
  export type Json = null | number | boolean | string | JsonArray | JsonObject;
  export interface JsonArray extends ReadonlyArray<Json> {
  }
  export interface JsonObject {
      readonly [x: string]: Json;
  }
  export type EventPayloads = {
      readonly "place.login": {
          readonly placeId: string;
          readonly bootId: string;
      };
      readonly "place.wake": {
          readonly placeId: string;
          readonly sleptMs: number;
      };
      readonly "place.boot": {
          readonly placeId: string;
          readonly bootId: string;
      };
      readonly "job.ended": {
          readonly jobId: string;
          readonly kind: string;
          readonly state: string;
          readonly exitCode: number | null;
          readonly placeId: string | null;
      };
      readonly "service.crashed": {
          readonly exitCode: number | null;
          readonly restarts: number;
      };
      readonly "github.pushed": {
          readonly repo: string;
          readonly repoId: string;
          readonly ref: string;
          readonly branch: string;
          readonly sha: string;
          readonly before: string | null;
          readonly pusher: string;
      };
      readonly "github.pr_synced": {
          readonly repo: string;
          readonly repoId: string;
          readonly pr: number;
          readonly action: string;
          readonly baseRef: string;
          readonly headRef: string;
          readonly headSha: string;
          readonly fork: boolean;
          readonly author: string;
          readonly trusted: boolean;
      };
      readonly "github.tagged": {
          readonly repo: string;
          readonly repoId: string;
          readonly tag: string;
          readonly sha: string;
      };
      readonly "site.submitted": {
          readonly collection: string;
          readonly rowId: string;
      };
      readonly "app.event": {
          readonly cardId: string;
          readonly name: string;
          readonly data?: {
              readonly [x: string]: Json;
          };
      };
      readonly "action.failed": {
          readonly action: string;
          readonly kind: "command" | "http";
          readonly consecutiveFailures: number;
          readonly authError: boolean;
          readonly error: string | null;
      };
      readonly "action.recovered": {
          readonly action: string;
          readonly kind: "command" | "http";
      };
      readonly "value.expiring": {
          readonly cardId: string;
          readonly key: string;
          readonly expiresAt: number;
          readonly daysLeft: number;
      };
      readonly "value.expired": {
          readonly cardId: string;
          readonly key: string;
          readonly expiresAt: number;
      };
      readonly "accounts.logged_out": {
          readonly cardId: string;
          readonly slotId: string;
          readonly provider: string;
      };
      readonly "accounts.stale": {
          readonly cardId: string;
          readonly slotId: string;
          readonly provider: string;
      };
      readonly "accounts.expiring": {
          readonly cardId: string;
          readonly slotId: string;
          readonly provider: string;
          readonly expiresAt: number | null;
      };
      readonly "accounts.ready": {
          readonly cardId: string;
          readonly slotId: string;
          readonly provider: string;
      };
  };
  type EventFields = {
      readonly id: string;
      readonly source: string;
      readonly v: number;
      readonly subject: string;
      readonly time: number;
      readonly seq: number;
      readonly causationId: string | null;
      readonly depth: number;
  };
  export type Outcome = {
      readonly _tag: "ack";
  } | {
      readonly _tag: "retry";
      readonly delay?: number;
  } | {
      readonly _tag: "snooze";
      readonly delay: number;
  } | {
      readonly _tag: "term";
      readonly reason: string;
  };
  type RecipeAction = {
      readonly kind?: "command" | "http";
      readonly title: string;
      readonly level: "use" | "control";
      readonly hidden?: boolean;
      readonly run?: ReadonlyArray<string>;
      readonly service?: string;
      readonly params?: {
          readonly [x: string]: {
              readonly type: "int";
              readonly min: number;
              readonly max: number;
          } | {
              readonly type: "enum";
              readonly values: ReadonlyArray<string>;
          } | {
              readonly type: "string";
              readonly pattern: string;
              readonly maxLength?: number;
          };
      };
      readonly url?: string;
      readonly method?: "GET" | "POST" | "HEAD";
      readonly headers?: {
          readonly [x: string]: string;
      };
      readonly body?: string;
      readonly expectStatus?: number | ReadonlyArray<number>;
      readonly expectJsonPath?: {
          readonly path: string;
          readonly equals: string | number | boolean;
      };
      readonly schedule?: string;
      readonly notify?: "on-fail" | "always" | "never";
      readonly trigger?: "login" | "wake" | "webhook";
      readonly concurrency?: "forbid" | "replace";
      readonly timeoutMs?: number;
      readonly cwd?: string;
      readonly secrets?: ReadonlyArray<string>;
  };
  export type ActiveSite = {
      readonly state?: boolean;
      readonly kv?: boolean;
      readonly live?: boolean;
      readonly visitorChoices?: boolean;
      readonly hooks?: {
          readonly [x: string]: {
              readonly target: {
                  readonly kind: "card";
                  readonly cardId: string;
                  readonly path: string;
                  readonly method?: "POST" | "PUT" | "PATCH";
              } | {
                  readonly kind: "external";
                  readonly urlStore: {
                      readonly storeId: string;
                      readonly key: string;
                  };
                  readonly method?: "POST" | "PUT" | "PATCH";
              };
              readonly envelope?: "kitshn" | "raw";
              readonly delivery?: "sync" | "queue";
              readonly maxAttempts?: number;
              readonly rateLimit?: false | {
                  readonly max: number;
                  readonly windowSec: number;
              };
              readonly maxBodyBytes?: number;
              readonly turnstile?: false | {
                  readonly secretStore: {
                      readonly storeId: string;
                      readonly key: string;
                  };
              };
              readonly level?: "use" | "control";
          };
      };
      readonly collections?: {
          readonly [x: string]: {
              readonly shape?: {
                  readonly fields: {
                      readonly [x: string]: {
                          readonly type: "string" | "number" | "boolean";
                          readonly optional?: boolean;
                          readonly nullable?: boolean;
                      };
                  };
                  readonly allowExtra?: boolean;
              };
              readonly rules?: {
                  readonly read?: "view" | "use" | "control" | "author" | "author | control" | "none";
                  readonly create?: "view" | "use" | "control" | "none";
                  readonly update?: "view" | "use" | "control" | "author" | "author | control" | "none";
                  readonly delete?: "view" | "use" | "control" | "author" | "author | control" | "none";
              };
              readonly indexes?: ReadonlyArray<string>;
              readonly createRateLimit?: false | {
                  readonly max: number;
                  readonly windowSec: number;
              };
              readonly maxCreateBodyBytes?: number;
          };
      };
      readonly queries?: {
          readonly [x: string]: {
              readonly level?: "view" | "use" | "control";
              readonly sql: string;
              readonly params?: ReadonlyArray<string>;
          };
      };
      readonly uploads?: {
          readonly enabled: boolean;
          readonly maxBytes?: number;
          readonly maxTotalBytes?: number;
          readonly read?: "view" | "use" | "control";
          readonly create?: "use" | "control";
          readonly delete?: "author" | "author | control" | "control";
      };
      readonly ops?: {
          readonly [x: string]: {
              readonly cardId: string;
              readonly op: string;
              readonly fixedInput?: {
                  readonly [x: string]: Json;
              };
              readonly allowInputKeys?: ReadonlyArray<string>;
              readonly level?: "use" | "control";
          };
      };
      readonly inbound?: {
          readonly [x: string]: {
              readonly auth: "wire" | {
                  readonly secretStore: {
                      readonly storeId: string;
                      readonly key: string;
                  };
              };
              readonly target: {
                  readonly kind: "collection";
                  readonly collection: string;
              } | {
                  readonly kind: "kv";
                  readonly key: string;
                  readonly mode?: "put" | "patch";
              };
              readonly maxBodyBytes?: number;
              readonly rateLimit?: false | {
                  readonly max: number;
                  readonly windowSec: number;
              };
          };
      };
      readonly notify?: {
          readonly enabled: boolean;
          readonly recipients: ReadonlyArray<string>;
          readonly level?: "use" | "control";
          readonly rateLimit?: false | {
              readonly max: number;
              readonly windowSec: number;
          };
      };
      readonly crons?: {
          readonly [x: string]: {
              readonly schedule: string;
              readonly hook: string;
              readonly payload?: Json;
          };
      };
  };
  export type RunOn = string | ReadonlyArray<string> | {
      readonly allOf: ReadonlyArray<string>;
  };
  export type Healthcheck = {
      readonly path?: string;
      readonly timeoutMs?: number;
      readonly intervalMs?: number;
  };
  export type DeployStrategy = "recreate" | "blue-green";
  export type RecipeField = "compose" | "cf-app" | "site" | "file" | "ports" | "service" | "card-actions" | "plugin";
  export type EventType = keyof EventPayloads;
  export type LocalEventType = "place.login" | "place.wake" | "place.boot";
  export type PayloadField<E extends EventType> = keyof EventPayloads[E] & string;
  export interface EventEnvelope<E extends EventType = EventType> extends EventFields {
      readonly type: E;
      readonly data: EventPayloads[E];
  }
  /**
   * How long, as a whole number and a unit: `30s`, `10m`, `2h` or `1d`. The recipe compiles it to milliseconds, so a
   * time reads the same here as `expiresIn` of a Wire, and no number hides its unit.
   */
  export type Duration = `${number}${"s" | "m" | "h" | "d"}`;
  /** Done. A callback that returns nothing acks too. */
  export const ack: () => Outcome;
  /** Run again later, which spends an attempt: after `delay`, else after the backoff of kitshn. */
  export const retry: (delay?: Duration) => Outcome;
  /** Run again after `delay` (at least 10 s) without spending an attempt. */
  export const snooze: (delay: Duration) => Outcome;
  /** Give up now: the delivery is dead and says `reason`. */
  export const term: (reason: string) => Outcome;
  /** What a callback gets besides the event. */
  export interface HandlerContext {
      /** 1 for the first run of the delivery. */
      readonly attempt: number;
      /** What the last `heartbeat` of an earlier attempt kept, else null. */
      readonly checkpoint: unknown;
      /**
       * Keeps the lease alive and, with an argument, keeps a small JSON checkpoint for the next attempt. `fenced` or
       * `canceled`: stop now, because the delivery is no longer this run's.
       */
      heartbeat(checkpoint?: unknown): Promise<"ok" | "fenced" | "canceled">;
  }
  /** A callback of a recipe, which a machine of `runOn` runs from a checkout of the repo. */
  export type Callback<E extends EventType = EventType> = (event: EventEnvelope<E>, context: HandlerContext) => Promise<Outcome | void> | Outcome | void;
  /** One op that kitshn runs as the subscriber, on the edge, with no machine. */
  export interface OpRun {
      readonly op: string;
      readonly input?: {
          readonly [key: string]: unknown;
      };
  }
  /** The options of `subscribe`. */
  export interface SubscriptionOptions<E extends EventType> {
      readonly on: E;
      readonly where?: {
          /** A card id, or `{ room }`: every card of that Room and its Folders. Default: the card of the app. */
          readonly subject?: string | {
              readonly room: string;
          };
          /** Each named payload field must equal its value. */
          readonly match?: Partial<EventPayloads[E]>;
      };
      /**
       * What runs: a shell command line (the event is in `$KITSHN_EVENT_JSON`), a function of this recipe, or one op
       * `{ op, input }` that kitshn runs with no machine.
       */
      readonly run: string | Callback<E> | OpRun;
      /** The machines that may run a command or a function; an op takes none. */
      readonly runOn?: RunOn;
      /** At most `limit` (default 1) running deliveries per `key` value; a new one queues, cancels the old, or drops. */
      readonly concurrency?: {
          readonly mode: "queue" | "cancel-previous" | "drop";
          readonly limit?: number;
          readonly key?: PayloadField<E>;
      };
      /** A new event replaces a waiting one of the same key, and runs after `period` of quiet. */
      readonly debounce?: {
          readonly key?: PayloadField<E>;
          readonly period: Duration;
      };
      /** At most `limit` deliveries of the same key start per `period`; the rest drop. */
      readonly throttle?: {
          readonly key?: PayloadField<E>;
          readonly limit: number;
          readonly period: Duration;
      };
      readonly retry?: {
          readonly maxAttempts?: number;
      };
      /** When a machine drops its run: wait for it (default), let another machine take it, or fail. */
      readonly onLost?: "wait-for-place" | "retry-elsewhere" | "fail";
      /** When every machine of `runOn` is offline: `true` keeps one run for later, else the event is skipped. */
      readonly catchUp?: boolean;
      /** Drop a delivery that no machine started in this time. */
      readonly startTimeout?: Duration;
      /** Kill a run of the command or function that takes longer, and retry it: default 15 minutes, at most 1 hour. */
      readonly timeout?: Duration;
      /** A command of a machine event also runs while the machine is offline, and kitshn hears of it later. */
      readonly offline?: E extends LocalEventType ? boolean : never;
      /** Vault cards whose keys the command or function gets as variables. */
      readonly secrets?: readonly string[];
      /** When the subscriber hears of a delivery that ends; default `on-fail`. */
      readonly notify?: "on-fail" | "always" | "never";
      /**
       * For `github.pr_synced`: skip a pull request whose author the repo card does not trust (default `true`). Only an op
       * may say `false`: the code of an untrusted pull request never runs on a machine.
       */
      readonly trustedAuthorsOnly?: E extends "github.pr_synced" ? boolean : never;
      /**
       * One op that kitshn runs instead, with no machine: `all-offline` when every machine of `runOn` is offline,
       * `untrusted-fork` for a pull request whose author the repo card does not trust. Such as
       * `{ when: "all-offline", op: "github.dispatch", input: { cardId: "repo-1", workflow: "ci.yml", ref: "main" } }`.
       */
      readonly fallback?: OpRun & {
          readonly when: E extends "github.pr_synced" ? "all-offline" | "untrusted-fork" : "all-offline";
      };
  }
  const SUBSCRIPTION: unique symbol;
  /** A subscription made by `subscribe`. Name it in `subscriptions` of an app. */
  export interface Subscription {
      readonly [SUBSCRIPTION]: object;
  }
  /**
   * Reacts to an event of a card or of every card of a Room. `kitshn deploy` keeps the subscriptions of a recipe in step,
   * as the Member who deploys, and each name is unique in the recipe.
   */
  export const subscribe: <E extends EventType>(options: SubscriptionOptions<E>) => Subscription;
  /** Who a suggested Wire is for. */
  export type Who = "everyone" | MemberName | {
      readonly email: string;
  } | {
      readonly machine: string;
  } | {
      readonly repo: string;
  };
  export interface SuggestedWire {
      readonly who: Who;
      readonly level: "view" | "use" | "control";
      /** Only these ops: an op name, `<plugin>.*` or `*`. */
      readonly ops?: readonly string[];
      readonly needsPasskey?: boolean;
      /** Ask this Member first. */
      readonly asks?: MemberName;
      /** Such as `15m`, `1h`, `24h` or `7d`. */
      readonly expiresIn?: string;
  }
  /**
   * Where the first deploy puts a new card and who reaches it. The Owner approves, changes or drops each part in the
   * Ask of the first deploy; after that the map owns placement and access.
   */
  export interface Suggest {
      /** A Room that does not exist yet becomes the Owner's default choice to create. */
      readonly room?: RoomName;
      readonly wires?: readonly SuggestedWire[];
  }
  const APP: unique symbol;
  /** One app of a recipe, made by a constructor. Pass it to `defineApp`, or to `needs` of another app. */
  export interface AppSpec {
      readonly [APP]: {
          readonly field: RecipeField;
          readonly options: Readonly<Record<string, unknown>>;
      };
  }
  /** A label such as `brew` becomes `brew.<zone>`; a name with a dot stays as it is. */
  export type Hostname = string;
  interface Previews {
      /** A label or a hostname with `{pr}`; default `<repo slug>[-<key>]-pr-{pr}.<zone>`. */
      readonly hostname?: string;
      readonly suggest?: Suggest;
      /** Swap a store card for another one in previews, or `null` to leave it out. */
      readonly stores?: {
          readonly [storeId: string]: string | null;
      };
  }
  /** A memory size as Docker takes it: a whole number and `k`, `m` or `g`, from `16m` to `512g`. */
  export type MemorySize = `${number}${"k" | "m" | "g"}`;
  /**
   * K-906: one cap for all the previews of a Compose app together. Production is never limited. Set `cpus`, `memory`,
   * or both. On a machine with no writable cgroup v2, each preview gets an even share instead, and the deploy says so.
   */
  export interface PreviewLimits {
      /** CPUs for all previews together, such as `1.5`; more than 0, at most 64. */
      readonly cpus?: number;
      readonly memory?: MemorySize;
  }
  interface ComposePreviews extends Previews {
      readonly limits?: PreviewLimits;
  }
  /** The gateway owner chooses listeners, certificates and upstream addresses. */
  export interface Gateway {
      readonly gatewayId: string;
      /** Only anonymous LAN routes can outlive the control connection. Revocation can be delayed until reconnect. */
      readonly serveOffline?: boolean;
      /** An empty list removes this Card's routes. */
      readonly routes: readonly ({
          readonly kind: "http";
          readonly hostname: string;
          readonly protocols: readonly ("http" | "https")[];
          readonly pathPrefix?: string;
          readonly stripPrefix?: boolean;
          readonly streaming?: boolean;
      } | {
          readonly kind: "tcp";
          readonly port: number;
      })[];
  }
  /** A machine app that serves only on the LAN. */
  interface Routed {
      /**
       * `"lan"`: kitshn makes no Cloudflare DNS record, Tunnel route or Access application for the card, so a full hostname
       * outside the zones of this kitshn works. The first deploy asks for it; a later deploy refuses a card it cannot verify
       * on the LAN. A LAN app has no previews.
       */
      readonly ingress?: "lan";
      /** A gateway serves only LAN workloads, so it implies `ingress: "lan"`. */
      readonly gateway?: Gateway;
  }
  interface AppCommon {
      /** The card id. Leave it out: kitshn then finds or creates the card of this repo and key. */
      readonly card?: string;
      /** The branch of `push` deploys; default the default branch of the repo. */
      readonly branch?: string;
      /** Apps of this recipe that deploy first (K-820). */
      readonly needs?: readonly AppSpec[];
      /** Made with `subscribe`, by a name that is unique in the recipe. */
      readonly subscriptions?: {
          readonly [name: string]: Subscription;
      };
  }
  interface WithEnv {
      readonly env?: Env;
      /** Every key of these store cards, besides `env`. */
      readonly stores?: readonly string[];
  }
  /** A `compose` or `cfApp` app that takes the keys of its own card, and of vault cards, at deploy time. */
  interface CardSecrets {
      /**
       * `true`: every key (secret or value) of the app's own card. A list: the keys of these vault cards (at most 10, the
       * later wins a key), then the app's own card. The deploy reads them under its own Wires (`secrets.read.*`). A preview
       * gets only the keys that allow previews, or their preview values. `KITSHN_<KEY>` params, `stores` and `env` win a key.
       */
      readonly secrets?: boolean | readonly string[];
  }
  interface Placed {
      readonly suggest?: Suggest;
      /** `true`: pull request previews at the default address. */
      readonly previews?: true | Previews;
  }
  /** A Docker Compose app on a machine of the set Deploy machines that `runsOn` names. */
  export const compose: (options?: AppCommon & Routed & WithEnv & CardSecrets & Omit<Placed, "previews"> & {
      /** `true`: pull request previews at the default address. */
      readonly previews?: true | ComposePreviews;
      /** Default `compose.yaml`, else `compose.yml`. */
      readonly file?: string;
      /** Default `<repo slug>`, or `<repo slug>-<key>` for an app other than `app`. */
      readonly hostname?: Hostname | readonly Hostname[];
      /** The port that the app listens on; without it, the socket `$KITSHN_DEFAULT_SOCKET`. */
      readonly port?: number;
      readonly build?: boolean;
      /** Default: any machine of Deploy machines. */
      readonly runsOn?: RunOn;
      /**
       * `"recreate"` (default) runs `docker compose up` in place. `"blue-green"` starts the new release next to the old
       * one, waits for `healthcheck`, then switches traffic with no downtime; with `port`, listen on `${KITSHN_PORT}`.
       */
      readonly strategy?: DeployStrategy;
      /** Blue-green only. `path`: an HTTP path that answers 200 to 399; without it, kitshn waits for a connection. */
      readonly healthcheck?: Healthcheck;
      /** A dump command that runs in `service` before each backup; kitshn backs up every named volume. */
      readonly backup?: {
          readonly service: ComposeService;
          readonly dump: readonly string[];
      };
      readonly actions?: {
          readonly [name: string]: Action;
      };
      /**
       * The proxy cards (at most 10) that the app calls on its proxy bridge (`KITSHN_MESH_URL` / `$KITSHN_MESH_SOCKET`).
       * Accepts either an array of proxy card ids or an `{ alias: cardId }` map (exposing `KITSHN_MESH_PROXY_<ALIAS>`).
       * Each deploy links the card to them, and the deployer must call each one itself (`use` with `proxy.call`).
       * A preview reaches none. Dropping a proxy unlinks it.
       */
      readonly proxies?: readonly string[] | Readonly<Record<string, string>>;
      /** Exact Compose host-access risk strings (`K-818`) that this app requests owner approval for. */
      readonly hostAccess?: readonly string[];
  }) => AppSpec;
  interface CfAssets {
      readonly folder: string;
      readonly runWorkerFirst?: boolean | readonly string[];
  }
  interface CfCommon extends AppCommon, Placed {
      /** Omitted: no address (a cron Worker). `true`: `<repo slug>[-<key>]`. */
      readonly hostname?: true | Hostname | readonly Hostname[];
      readonly build?: string;
  }
  /** A Worker on the Cloudflare edge, with optional static assets. */
  export interface CfWorker extends CfCommon, WithEnv, CardSecrets {
      readonly main: string;
      readonly compatibilityDate: string;
      readonly compatibilityFlags?: readonly string[];
      readonly assets?: string | CfAssets;
      readonly kv?: readonly string[];
      readonly durableObjects?: {
          readonly [binding: string]: string;
      };
      readonly crons?: readonly string[];
  }
  /** Custom Worker JS; a site of static files alone is `site`. */
  export const cfApp: (options: CfWorker) => AppSpec;
  /** A level on the site. `author` matches only the signed-in person who made the row or the file. */
  export type RowRule = "view" | "use" | "control" | "author" | "author | control" | "none";
  /** Calls per visitor in a window, or `false` for no limit. */
  export type RateLimit = false | {
      readonly max: number;
      readonly windowSec: number;
  };
  /** A secret of a card. kitshn reads its value when it needs it, so the recipe never holds it. */
  export interface SecretRef {
      readonly storeId: string;
      readonly key: string;
  }
  export type SiteHook = NonNullable<ActiveSite["hooks"]>[string];
  /**
   * Every file under `output`, except dot files, to a `site` card. Any Active Site field turns on its runtime at
   * `/_kitshn/*`; `kitshn deploy` binds them all to the release, so a field that the recipe drops goes off.
   * Without `card`, kitshn finds or makes the card of this repo and key: on `place-edge`, or with `runsOn` on a machine.
   */
  export const site: (options: AppCommon & Routed & Placed & ActiveSite & {
      readonly output: string;
      /** A shell command that writes `output` before the deploy publishes it, such as `npm ci && npm run build`. */
      readonly build?: string;
      /** Omitted: no address of its own. `true`: `<repo slug>[-<key>]`. */
      readonly hostname?: true | Hostname | readonly Hostname[];
      /** The machines that may serve it (as for `compose`); without it, it runs on `place-edge`. */
      readonly runsOn?: RunOn;
      /** Serve index.html or a specified HTML file for document navigations that miss every file. */
      readonly spa?: boolean | {
          readonly fallback: string;
      };
      /** A site on a machine: list a folder with no `index.html`. */
      readonly autoindex?: boolean;
      /** A site on a machine: headers of every answer (never `Set-Cookie` or transport headers). */
      readonly headers?: {
          readonly [name: string]: string;
      };
  }) => AppSpec;
  /** One file to a `file` card. */
  export const file: (options: AppCommon & {
      readonly path: string;
  }) => AppSpec;
  /** A game port: DNS records, doors and a relay. */
  export const ports: (options: AppCommon & {
      readonly hostname: Hostname;
      readonly port: number;
      readonly protocol: "tcp" | "udp";
      readonly srv?: string;
      /** One world folder, with the commands around its backup. */
      readonly backup?: {
          readonly paths: readonly [string];
          readonly dump?: readonly string[];
          readonly quiesce?: readonly string[];
          readonly resume?: readonly string[];
          readonly stop?: readonly string[];
          readonly start?: readonly string[];
      };
  }) => AppSpec;
  /**
   * The Actions of a card that already runs on a machine: the machine itself, or a card placed on one. `card` defaults to
   * the app key. `kitshn deploy` sends them with `actions.configure`, so an Action that the recipe drops goes.
   */
  /**
   * One process that the daemon of a machine keeps running (`kitshn apply` on this machine, `kitshn deploy` on its card):
   * `command` is its argv; `restart` is `on-failure` by default; `port` and `hostname` when it serves HTTP.
   */
  export const service: (options: AppCommon & Routed & WithEnv & {
      readonly command: readonly [string, ...string[]];
      /** Deploy committed files from the recipe directory over a direct Session. */
      readonly source?: boolean;
      readonly runsOn?: RunOn;
      readonly actions?: {
          readonly [name: string]: Action;
      };
      readonly cwd?: string;
      readonly restart?: "always" | "on-failure" | "never";
      readonly port?: number;
      readonly hostname?: Hostname | readonly Hostname[];
  }) => AppSpec;
  export const cardActions: (options: AppCommon & {
      readonly actions: {
          readonly [name: string]: Action;
      };
  }) => AppSpec;
  /** A custom plugin: kitshn passes `config` to `<kind>.deploy`. The app options go in `options`. */
  export const plugin: <const K extends string>(kind: K, config: K extends keyof PluginConfigs ? PluginConfigs[K] : unknown, options?: AppCommon & WithEnv & {
      readonly backup?: {
          readonly paths: readonly string[];
          readonly dump?: readonly string[];
          readonly quiesce?: readonly string[];
          readonly resume?: readonly string[];
          readonly stop?: readonly string[];
          readonly start?: readonly string[];
      };
  }) => AppSpec;
  const RECIPE: unique symbol;
  const CALLBACK: unique symbol;
  /** The default export of `kitshn.recipe.ts`. */
  export interface Recipe {
      readonly [RECIPE]: (inputs: Inputs, files: {
          readonly exists: (path: string) => boolean;
      }) => unknown;
      /** The function of the subscription `name`, for the machine that runs it; null when its `run` is none. */
      readonly [CALLBACK]: (inputs: Inputs, name: string) => Callback | null;
  }
  /** The recipe of a repo with one app (key `app`). */
  export const defineApp: (spec: AppSpec | ((inputs: Inputs) => AppSpec)) => Recipe;
  /** The named apps of a repo. Each key starts with a lowercase letter and may contain digits and internal hyphens. */
  export const defineApps: <const K extends string>(specs: { readonly [P in K]: AppSpec; } | ((inputs: Inputs) => { readonly [P in K]: AppSpec; })) => Recipe;
  export {};
  export interface KitshnFacts {
  }
}
