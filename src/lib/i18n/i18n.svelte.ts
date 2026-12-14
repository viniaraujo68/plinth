import {
  interpolate,
  matchLocale,
  pickPhrase,
  type Dictionary,
  type TranslationParams,
} from "./translate.js";

export interface I18nOptions<L extends string> {
  /** Every locale's strings. The keys of this object are the locales the app offers. */
  dictionaries: Readonly<Record<L, Dictionary>>;
  /** The BCP 47 tag of each locale — what `Intl` and `<html lang>` are given. */
  tags: Readonly<Record<L, string>>;
  /**
   * The app's primary locale. The server always renders it, a key missing from the current
   * dictionary is looked up in it, and a reader whose browser asks for nothing on offer gets it
   * unless {@link I18nOptions.unmatched} says otherwise.
   */
  fallback: L;
  /**
   * The locale for a browser whose languages match none on offer. Defaults to `fallback`; an app
   * written for one country usually wants its international locale here instead, so a French
   * reader lands on English rather than on Portuguese.
   */
  unmatched?: L;
  /** Where the reader's pick is remembered across visits. `null` remembers nothing. */
  storageKey?: string | null;
  /**
   * Also keep the current locale in the {@link LOCALE_COOKIE} cookie, the one store a server can
   * read, so it can render the page in the reader's language. Off by default.
   */
  cookie?: boolean;
  /**
   * On the server, the locale of the request being rendered. The instance is shared by every
   * request, so it cannot hold one itself: the app answers per request, typically from an
   * `AsyncLocalStorage` its `handle` hook fills from {@link LOCALE_COOKIE} and `Accept-Language`.
   * Not called in the browser. A locale not on offer, or no answer, renders `fallback`.
   */
  serverLocale?: () => L | null | undefined;
}

/**
 * Name of the cookie the browser keeps the locale in when {@link I18nOptions.cookie} is on. A
 * cookie because it is the only client-side store a server can read.
 */
export const LOCALE_COOKIE = "locale";

/** The `document.cookie` assignment that remembers `locale` for a year, site-wide. */
export const localeCookie = (locale: string): string =>
  `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;

/**
 * The locale an app is shown in, and the `t()` that reads from it.
 *
 * Build one per app, at module level, and import it wherever text is rendered: `locale` is
 * `$state`, so every `t()` read in a template or a `$derived` re-renders when it changes.
 *
 * On the server the instance is shared by every request the process handles, so it refuses to
 * switch — a switch there would leak one visitor's language into the next one's page. It renders
 * what {@link I18nOptions.serverLocale} answers for the request, or the fallback locale; the
 * browser corrects the text during hydration when the two disagree.
 */
export class I18n<L extends string> {
  #locale: L = $state() as L;

  /** The current locale. Switch it with {@link I18n.setLocale}, which also remembers the pick. */
  get locale(): L {
    return typeof window === "undefined" ? this.#requestLocale() : this.#locale;
  }

  set locale(locale: L) {
    this.#locale = locale;
  }

  /** Every locale on offer, in the order the dictionaries were declared. */
  readonly locales: readonly L[];

  readonly #dictionaries: Readonly<Record<L, Dictionary>>;
  readonly #tags: Readonly<Record<L, string>>;
  readonly #fallback: L;
  readonly #storageKey: string | null;
  readonly #cookie: boolean;
  readonly #serverLocale: (() => L | null | undefined) | undefined;

  constructor({
    dictionaries,
    tags,
    fallback,
    unmatched,
    storageKey = null,
    cookie = false,
    serverLocale,
  }: I18nOptions<L>) {
    this.#dictionaries = dictionaries;
    this.#tags = tags;
    this.#fallback = fallback;
    this.#storageKey = storageKey;
    this.#cookie = cookie;
    this.#serverLocale = serverLocale;
    this.locales = Object.keys(dictionaries) as L[];
    this.#locale = this.#initial(unmatched ?? fallback);
    this.#applyLang();
    this.#writeCookie();
  }

  /** The BCP 47 tag of the current locale, for `Intl` formatters and `toLocaleDateString`. */
  get tag(): string {
    return this.#tags[this.locale] ?? this.#tags[this.#fallback];
  }

  /**
   * The text for `key` in the current locale, with `{name}` placeholders filled from `params` and
   * a plural form picked by `params.count`. A key the current dictionary lacks is read from the
   * fallback one; a key neither has renders as itself — loud on screen, harmless otherwise.
   *
   * An arrow property rather than a method, so `const { t } = i18n` keeps working.
   */
  t = (key: string, params?: TranslationParams): string => {
    const locale = this.locale;
    const phrase = this.#dictionaries[locale]?.[key] ?? this.#dictionaries[this.#fallback]?.[key];
    return phrase === undefined ? key : interpolate(pickPhrase(phrase, params), params);
  };

  /** Whether any dictionary has `key` — for text that is optional rather than missing. */
  has = (key: string): boolean =>
    key in (this.#dictionaries[this.locale] ?? {}) ||
    key in (this.#dictionaries[this.#fallback] ?? {});

  /** Switches to `locale` and remembers it. Ignored on the server and for a locale not on offer. */
  setLocale = (locale: L): void => {
    if (typeof window === "undefined" || !this.locales.includes(locale)) return;
    this.#locale = locale;
    this.#remember(locale);
    this.#applyLang();
    this.#writeCookie();
  };

  #requestLocale(): L {
    const asked = this.#serverLocale?.();
    return asked && this.locales.includes(asked) ? asked : this.#fallback;
  }

  #initial(unmatched: L): L {
    if (typeof window === "undefined") return this.#fallback;
    const saved = this.#remembered() ?? this.#cookieLocale();
    if (saved) return saved;
    const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
    return matchLocale(languages.filter(Boolean), this.#tags) ?? unmatched;
  }

  #remembered(): L | null {
    if (!this.#storageKey) return null;
    try {
      const saved = localStorage.getItem(this.#storageKey) as L | null;
      return saved && this.locales.includes(saved) ? saved : null;
    } catch {
      // Storage blocked: fall through to the browser's languages.
      return null;
    }
  }

  #cookieLocale(): L | null {
    if (!this.#cookie) return null;
    const saved = new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([\\w-]+)`).exec(document.cookie)?.[1];
    return saved && this.locales.includes(saved as L) ? (saved as L) : null;
  }

  #writeCookie() {
    if (this.#cookie && typeof document !== "undefined")
      document.cookie = localeCookie(this.#locale);
  }

  #remember(locale: L) {
    if (!this.#storageKey) return;
    try {
      localStorage.setItem(this.#storageKey, locale);
    } catch {
      // Storage blocked, as in some private modes: the pick still holds for this visit.
    }
  }

  #applyLang() {
    if (typeof document !== "undefined") document.documentElement.lang = this.tag;
  }
}

/** An {@link I18n} for `options` — the one place an app declares its locales. */
export const createI18n = <L extends string>(options: I18nOptions<L>): I18n<L> => new I18n(options);
