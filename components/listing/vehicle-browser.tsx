"use client"

import { useDeferredValue, useEffect, useId, useMemo, useState, type ReactNode } from "react"
import { ChevronDown, RotateCcw, Search, SearchX, SlidersHorizontal, X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { whatsappLink } from "@/config/site"
import { WhatsAppIcon } from "@/components/ui/icons"
import type { BodyType, FuelType, Transmission } from "@/data/vehicles"
import { formatKm, formatPrice } from "@/lib/format"
import { cn } from "@/lib/utils"

/** Dados mínimos de cada viatura para filtrar no browser (o cartão vem já desenhado do servidor). */
export type ListingItem = {
  id: string
  make: string
  model: string
  version: string
  year: number
  mileageKm: number
  price: number | null
  fuel: FuelType
  transmission: Transmission
  bodyType: BodyType
  color: string
}

type Filters = {
  q: string
  make: string
  model: string
  fuel: string
  gearbox: string
  body: string
  price: string
  km: string
  year: string
  sort: string
}

const EMPTY: Filters = { q: "", make: "", model: "", fuel: "", gearbox: "", body: "", price: "", km: "", year: "", sort: "" }
const KEYS = Object.keys(EMPTY) as (keyof Filters)[]

const PRICE_STEPS = [10_000, 15_000, 20_000, 25_000, 30_000, 40_000, 50_000]
const KM_STEPS = [50_000, 100_000, 150_000, 200_000]
const SORTS = ["recommended", "priceAsc", "priceDesc", "kmAsc", "yearDesc"] as const

/** Minúsculas e sem acentos: "Série" encontra "serie". */
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()

const unique = <T,>(values: T[]) => [...new Set(values)]

/**
 * Pesquisa por texto + filtros. As viaturas aparecem todas logo à partida; os filtros só reduzem
 * a lista. O estado fica no URL (?q=…&make=…) para se poder partilhar ou voltar atrás.
 */
export function VehicleBrowser({ items, cards }: { items: ListingItem[]; cards: Record<string, ReactNode> }) {
  const t = useTranslations("listing")
  const tl = useTranslations("labels")
  const locale = useLocale()
  const uid = useId()
  const [filters, setFilters] = useState<Filters>(EMPTY)
  const [panelOpen, setPanelOpen] = useState(false)
  const query = useDeferredValue(filters.q)

  // Lê os filtros do URL depois de carregar (a página é estática; o HTML tem sempre todas as viaturas).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = { ...EMPTY }
    for (const key of KEYS) fromUrl[key] = params.get(key) ?? ""
    if (KEYS.some((key) => fromUrl[key])) setFilters(fromUrl) // eslint-disable-line react-hooks/set-state-in-effect
  }, [])

  // Escreve os filtros no URL sem recarregar nem acrescentar entradas ao histórico.
  useEffect(() => {
    const params = new URLSearchParams()
    for (const key of KEYS) if (filters[key]) params.set(key, filters[key])
    const search = params.toString()
    const url = `${window.location.pathname}${search ? `?${search}` : ""}`
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", url)
  }, [filters])

  const set = (key: keyof Filters, value: string) =>
    setFilters((prev) => ({ ...prev, [key]: value, ...(key === "make" ? { model: "" } : {}) }))

  // Texto pesquisável de cada viatura, no idioma da página (ex.: "gasóleo"/"diesel", "automática").
  const haystacks = useMemo(
    () =>
      Object.fromEntries(
        items.map((item) => [
          item.id,
          normalize(
            [
              item.make,
              item.model,
              item.version,
              item.year,
              tl(`fuel.${item.fuel}`),
              tl(`transmission.${item.transmission}`),
              tl(`bodyType.${item.bodyType}`),
              tl(`color.${item.color}`),
            ].join(" "),
          ),
        ]),
      ),
    [items, tl],
  )

  const options = useMemo(
    () => ({
      make: unique(items.map((i) => i.make)).sort(),
      model: unique(items.filter((i) => !filters.make || i.make === filters.make).map((i) => i.model)).sort(),
      fuel: unique(items.map((i) => i.fuel)),
      gearbox: unique(items.map((i) => i.transmission)),
      body: unique(items.map((i) => i.bodyType)),
      year: unique(items.map((i) => i.year)).sort((a, b) => b - a),
    }),
    [items, filters.make],
  )

  const results = useMemo(() => {
    const words = normalize(query).split(/[\s,;]+/).filter(Boolean)
    const maxPrice = Number(filters.price) || Infinity
    const maxKm = Number(filters.km) || Infinity
    const minYear = Number(filters.year) || 0

    const list = items.filter(
      (i) =>
        // Palavras compridas também valem sem a última letra: "automático" encontra "automática".
        words.every((w) => haystacks[i.id].includes(w) || (w.length >= 5 && haystacks[i.id].includes(w.slice(0, -1)))) &&
        (!filters.make || i.make === filters.make) &&
        (!filters.model || i.model === filters.model) &&
        (!filters.fuel || i.fuel === filters.fuel) &&
        (!filters.gearbox || i.transmission === filters.gearbox) &&
        (!filters.body || i.bodyType === filters.body) &&
        (maxPrice === Infinity || (i.price !== null && i.price <= maxPrice)) &&
        i.mileageKm <= maxKm &&
        i.year >= minYear,
    )

    const price = (i: ListingItem, empty: number) => i.price ?? empty
    switch (filters.sort) {
      case "priceAsc": return list.sort((a, b) => price(a, Infinity) - price(b, Infinity))
      case "priceDesc": return list.sort((a, b) => price(b, -1) - price(a, -1))
      case "kmAsc": return list.sort((a, b) => a.mileageKm - b.mileageKm)
      case "yearDesc": return list.sort((a, b) => b.year - a.year)
      default: return list
    }
  }, [items, haystacks, query, filters])

  const activeCount = KEYS.filter((key) => key !== "sort" && key !== "q" && filters[key]).length
  const hasAny = activeCount > 0 || filters.q !== ""

  const selects: { key: keyof Filters; label: string; values: { value: string; label: string }[] }[] = [
    { key: "make", label: t("make"), values: options.make.map((v) => ({ value: v, label: v })) },
    { key: "model", label: t("model"), values: options.model.map((v) => ({ value: v, label: v })) },
    { key: "price", label: t("priceMax"), values: PRICE_STEPS.map((v) => ({ value: String(v), label: t("upTo", { value: formatPrice(locale, v) }) })) },
    { key: "km", label: t("kmMax"), values: KM_STEPS.map((v) => ({ value: String(v), label: t("upTo", { value: formatKm(locale, v) }) })) },
    { key: "year", label: t("yearMin"), values: options.year.map((v) => ({ value: String(v), label: t("from", { year: v }) })) },
    { key: "fuel", label: t("fuel"), values: options.fuel.map((v) => ({ value: v, label: tl(`fuel.${v}`) })) },
    { key: "gearbox", label: t("transmission"), values: options.gearbox.map((v) => ({ value: v, label: tl(`transmission.${v}`) })) },
    { key: "body", label: t("body"), values: options.body.map((v) => ({ value: v, label: tl(`bodyType.${v}`) })) },
  ]

  const selectClass =
    "h-12 w-full cursor-pointer appearance-none rounded-xl border border-white/15 bg-white/[0.04] bg-[url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22white%22%20stroke-width%3D%222.5%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')] bg-[length:12px] bg-[right_1rem_center] bg-no-repeat pl-4 pr-10 text-sm font-semibold text-white outline-none transition-colors hover:border-white/30 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 [&>option]:bg-neutral-900"

  return (
    <div>
      {/* Pesquisa por texto */}
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          ;(document.activeElement as HTMLElement | null)?.blur()
          document.getElementById(`${uid}-results`)?.scrollIntoView({ behavior: "smooth", block: "start" })
        }}
        className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.04] p-2 pl-4 transition-colors focus-within:border-primary"
      >
        <Search className="h-5 w-5 shrink-0 text-white/50" aria-hidden="true" />
        <label htmlFor={`${uid}-q`} className="sr-only">{t("searchLabel")}</label>
        <input
          id={`${uid}-q`}
          type="search"
          value={filters.q}
          onChange={(event) => set("q", event.target.value)}
          placeholder={t("searchPlaceholder")}
          autoComplete="off"
          enterKeyHint="search"
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/40 [&::-webkit-search-cancel-button]:hidden"
        />
        {filters.q && (
          <button
            type="button"
            onClick={() => set("q", "")}
            aria-label={t("clearSearch")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="submit"
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/85 sm:px-6"
        >
          <Search className="h-4 w-4 sm:hidden" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("searchButton")}</span>
        </button>
      </form>

      {/* Filtros: sempre visíveis a partir do tablet; no telemóvel abrem num botão. */}
      <div className="mt-6 rounded-3xl border border-white/10 bg-card p-4 md:p-6">
        <button
          type="button"
          onClick={() => setPanelOpen((open) => !open)}
          aria-expanded={panelOpen}
          aria-controls={`${uid}-filters`}
          className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-sm font-bold text-white md:hidden"
        >
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
            {t("filters")}
            {activeCount > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{activeCount}</span>
            )}
          </span>
          <ChevronDown aria-hidden="true" className={cn("h-5 w-5 text-white/60 transition-transform", panelOpen && "rotate-180")} />
        </button>

        <div id={`${uid}-filters`} className={cn("md:block", panelOpen ? "block pt-3" : "hidden")}>
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            {selects.map(({ key, label, values }) => (
              <div key={key}>
                <label htmlFor={`${uid}-${key}`} className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.12em] text-white/55">
                  {label}
                </label>
                <select
                  id={`${uid}-${key}`}
                  value={filters[key]}
                  onChange={(event) => set(key, event.target.value)}
                  className={cn(selectClass, filters[key] && "border-primary/70")}
                >
                  <option value="">{t("any")}</option>
                  {values.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Contagem, ordenação e limpar */}
      <div id={`${uid}-results`} className="mt-8 flex scroll-mt-28 flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-white/70" role="status" aria-live="polite">
          {t("results", { count: results.length })}
        </p>
        <div className="flex items-center gap-3">
          {hasAny && (
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...EMPTY, sort: prev.sort }))}
              className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-semibold text-white/75 hover:bg-white/5 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t("reset")}
            </button>
          )}
          <label htmlFor={`${uid}-sort`} className="sr-only">{t("sort")}</label>
          <select
            id={`${uid}-sort`}
            value={filters.sort}
            onChange={(event) => set("sort", event.target.value)}
            className={cn(selectClass, "h-10 w-auto")}
          >
            {SORTS.map((sort) => (
              <option key={sort} value={sort === "recommended" ? "" : sort}>{t(`sortOptions.${sort}`)}</option>
            ))}
          </select>
        </div>
      </div>

      {results.length > 0 ? (
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
          {results.map((item) => (
            <li key={item.id}>{cards[item.id]}</li>
          ))}
        </ul>
      ) : (
        <div className="mt-6">
          <div className="rounded-3xl border border-white/10 bg-card px-6 py-10 text-center md:py-14">
            <SearchX className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
            <p className="mx-auto mt-4 max-w-xl text-lg font-extrabold text-white md:text-xl">{t("noResults")}</p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-white/60">{t("noResultsHint")}</p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...EMPTY, sort: prev.sort }))}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-black transition-colors hover:bg-primary hover:text-white"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t("reset")}
              </button>
              <a
                href={whatsappLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/20 px-6 text-sm font-bold text-white transition-colors hover:border-white"
              >
                <WhatsAppIcon className="h-4 w-4" />
                {t("askUs")}
              </a>
            </div>
          </div>

          {items.length > 0 && (
            <section aria-labelledby={`${uid}-suggestions`} className="mt-12">
              <h2 id={`${uid}-suggestions`} className="text-2xl font-extrabold tracking-[-0.02em] text-white md:text-3xl">
                {t("suggestions")}
              </h2>
              <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
                {items.map((item) => (
                  <li key={item.id}>{cards[item.id]}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
