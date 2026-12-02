import type { Metadata } from "next"
import { getTranslations, setRequestLocale } from "next-intl/server"
import { siteConfig } from "@/config/site"
import { vehicleName, vehicles } from "@/data/vehicles"
import { absoluteUrl, buildAlternates, localizedPath, ogLocale } from "@/lib/seo"
import { Header } from "@/components/layout/header"
import { Footer } from "@/components/layout/footer"
import { FloatingWhatsApp } from "@/components/layout/floating-whatsapp"
import { VehicleCard } from "@/components/vehicle/vehicle-card"
import { VehicleBrowser, type ListingItem } from "@/components/listing/vehicle-browser"

type Props = { params: Promise<{ locale: string }> }

const PATH = "/veiculos"

/** Viaturas da página: as vendidas não aparecem (continuam acessíveis pelo seu URL). */
const listed = () => vehicles.filter((vehicle) => vehicle.status !== "sold")

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: "listing" })
  const title = t("metaTitle")
  const description = t("metaDescription")
  const image = listed()[0]?.ogImage

  return {
    title,
    description,
    alternates: buildAlternates(locale, PATH),
    openGraph: {
      type: "website",
      title: `${title} | ${siteConfig.name}`,
      description,
      url: absoluteUrl(localizedPath(locale, PATH)),
      siteName: siteConfig.name,
      locale: ogLocale[locale],
      ...(image && { images: [{ url: image, width: 1200, height: 630 }] }),
    },
  }
}

/**
 * Página "Veículos": pesquisa por texto e filtros. É estática (gerada no build) e o HTML já
 * traz todas as viaturas, para o Google e para quem não tem JavaScript; a filtragem é feita
 * no browser, sem pedidos ao servidor.
 */
export default async function VehiclesPage({ params }: Props) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations("listing")
  const tn = await getTranslations("nav")
  const list = listed()

  const items: ListingItem[] = list.map((v) => ({
    id: v.id,
    make: v.make,
    model: v.model,
    version: v.version,
    year: v.year,
    mileageKm: v.mileageKm,
    price: v.price,
    fuel: v.fuel,
    transmission: v.transmission,
    bodyType: v.bodyType,
    color: v.color,
  }))
  const cards = Object.fromEntries(list.map((v) => [v.id, <VehicleCard key={v.id} vehicle={v} />]))

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: t("title"),
      numberOfItems: list.length,
      itemListElement: list.map((v, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: `${vehicleName(v)} ${v.year}`,
        url: absoluteUrl(localizedPath(locale, `/veiculo/${v.id}`)),
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: siteConfig.name, item: absoluteUrl(localizedPath(locale, "/")) },
        { "@type": "ListItem", position: 2, name: tn("vehicles"), item: absoluteUrl(localizedPath(locale, PATH)) },
      ],
    },
  ]

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Header />
      <main className="relative min-h-screen">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,oklch(0.58_0.24_25/0.18),transparent_65%)]" />
        <div className="container relative mx-auto max-w-6xl px-4 pb-20 pt-6 md:pb-28 md:pt-12">
          <header className="mx-auto mb-8 max-w-2xl text-center md:mb-10">
            <p className="mb-4 inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.3em] text-white/55">
              <span className="h-px w-8 bg-primary" aria-hidden="true" />
              {t("eyebrow")}
              <span className="h-px w-8 bg-primary" aria-hidden="true" />
            </p>
            <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.03em] text-white md:text-5xl">{t("title")}</h1>
            <p className="mt-4 text-base text-white/60 md:text-lg">{t("subtitle")}</p>
          </header>

          <VehicleBrowser items={items} cards={cards} />
        </div>
      </main>
      <Footer />
      <FloatingWhatsApp />
    </>
  )
}
