import type { Prisma } from "@/generated/prisma/client";
import type { Db } from "@/server/db";

type Tx = Prisma.TransactionClient;
type Step = [key: string, run: (tx: Tx) => Promise<void>];

/** Her adım bir kez ve kaydıyla aynı işlemde uygulanır; sonraki çalıştırma admin değişikliğine dokunmaz. */
export async function runSteps(db: Db, steps: Step[]): Promise<string[]> {
  const applied: string[] = [];
  for (const [key, run] of steps) {
    const done = await db.$transaction(
      async (tx) => {
        const { count } = await tx.seedRun.createMany({ data: [{ key }], skipDuplicates: true });
        if (count === 0) return false;
        await run(tx);
        return true;
      },
      // Yeni başlamış veya yüklü sunucuda ilk bağlantı 2 sn varsayılanını aşabilir.
      { maxWait: 20_000, timeout: 30_000 },
    );
    if (done) applied.push(key);
  }
  return applied;
}

const AREAS = ["Baarn", "Eemnes", "Soest", "Bilthoven", "Hilversum", "Utrecht", "Amsterdam", "Amersfoort", "Leusden", "Schiphol"];

const STEPS: Step[] = [
  [
    "001-service-areas",
    async (tx) => {
      // Yerleşim kodları 008 adımında eklenir.
      await tx.serviceArea.createMany({
        data: AREAS.map((name) => ({
          code: name.toLowerCase(),
          name,
          isBase: name === "Baarn",
          isCore: name === "Baarn" || name === "Utrecht",
        })),
      });
    },
  ],
  [
    "002-pricing-v1",
    async (tx) => {
      const now = new Date();
      const areas = new Map((await tx.serviceArea.findMany()).map((area) => [area.name, area.id]));
      const baarn = areas.get("Baarn")!;
      await tx.pricingVersion.create({
        data: {
          number: 1,
          status: "PUBLISHED",
          effectiveFrom: now,
          publishedAt: now,
          perKmCents: 300,
          minimumCents: 1000,
          vatBps: 900,
          note: "Başlangıç tarifesi",
          fixedRoutes: {
            create: AREAS.map((name, index) => ({
              originAreaId: baarn,
              destinationAreaId: areas.get(name)!,
              priceCents: name === "Baarn" ? 1000 : null,
              active: name === "Baarn",
              sortOrder: index,
            })),
          },
        },
      });
    },
  ],
  [
    "003-cancellation-policy-v1",
    async (tx) => {
      await tx.policyVersion.create({
        data: {
          number: 1,
          status: "PUBLISHED",
          publishedAt: new Date(),
          freeMinutes: 120,
          rateBps: 1500,
          tiers: {
            create: [
              { tierIndex: 1, lowerCents: 0, capCents: 1500 },
              { tierIndex: 2, lowerCents: 10000, capCents: 2000 },
              { tierIndex: 3, lowerCents: 20000, capCents: 3000 },
              { tierIndex: 4, lowerCents: 50000, capCents: 5000 },
            ],
          },
        },
      });
    },
  ],
  [
    "004-resources",
    async (tx) => {
      const baarn = await tx.serviceArea.findUniqueOrThrow({ where: { code: "baarn" } });
      const vehicle = await tx.resource.create({ data: { type: "VEHICLE" } });
      const driver = await tx.resource.create({ data: { type: "DRIVER" } });
      await tx.vehicle.create({
        data: { resourceId: vehicle.id, name: "Auto 1", passengerCapacity: 4, baseAreaId: baarn.id, baseLabel: "Baarn" },
      });
      await tx.driver.create({ data: { resourceId: driver.id, name: "Chauffeur 1" } });
    },
  ],
  [
    "005-operation-settings-v1",
    async (tx) => {
      await tx.operationSetting.create({
        data: {
          version: 1,
          slotMinutes: 15,
          bufferMinutes: 15,
          minimumNoticeMinutes: 120,
          maximumAdvanceDays: 180,
          quoteValidityMinutes: 15,
          proposalReplyMinutes: 30,
          showAvailability: false,
          airportMarginMinutes: 15,
          reviewOutOfRegion: true,
          adminEmailEnabled: true,
          adminPushEnabled: false,
        },
      });
      // Örnek çalışma saatleri; kesin takvimi işletme girer.
      await tx.workWindow.createMany({
        data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
          weekday,
          startMinute: 7 * 60,
          endMinute: 23 * 60,
          validFrom: new Date("2027-01-01"),
        })),
      });
    },
  ],
  [
    "006-popular-places",
    async (tx) => {
      // Konum doğrulanana kadar pasif; koordinat uydurulmaz.
      const places = [
        { code: "station-baarn", address: "Station Baarn, Baarn", nl: "Station Baarn", en: "Baarn station", tr: "Baarn İstasyonu" },
        { code: "utrecht-centraal", address: "Utrecht Centraal, Utrecht", nl: "Utrecht Centraal", en: "Utrecht Central", tr: "Utrecht Merkez İstasyonu" },
        { code: "schiphol", address: "Schiphol Airport, Schiphol", nl: "Luchthaven Schiphol", en: "Schiphol Airport", tr: "Schiphol Havalimanı" },
      ];
      for (const [sortOrder, { code, address, nl, en, tr }] of places.entries()) {
        await tx.popularPlace.create({
          data: {
            code,
            address,
            source: "MANUAL",
            sortOrder,
            translations: {
              create: [
                { locale: "NL", name: nl },
                { locale: "EN", name: en },
                { locale: "TR", name: tr },
              ],
            },
          },
        });
      }
    },
  ],
  [
    "007-number-sequences",
    async (tx) => {
      await tx.numberSequence.createMany({
        data: [
          { key: "booking", nextValue: 1001 },
          { key: "quote_request", nextValue: 1 },
        ],
      });
    },
  ],
  [
    "008-area-settlements",
    async (tx) => {
      // BAG yerleşim kodları, PDOK Locatieserver'dan okundu (2027-01-01). Yalnız aynı adlı yerleşim; çevresi ayrıca eklenir.
      const codes = { baarn: "1092", eemnes: "1037", soest: "1013", bilthoven: "2935", hilversum: "1036", utrecht: "3295", amsterdam: "3594", amersfoort: "1664", leusden: "2638", schiphol: "1618" };
      for (const [code, settlementCode] of Object.entries(codes)) {
        const area = await tx.serviceArea.findUniqueOrThrow({ where: { code }, include: { settlements: true } });
        if (area.settlements.length) continue;
        await tx.serviceAreaSettlement.create({ data: { serviceAreaId: area.id, source: "BAG", settlementCode, name: area.name } });
      }
    },
  ],
  [
    "009-popular-place-positions",
    async (tx) => {
      // Buluşma sokağının PDOK Locatieserver'daki yeri (2027-01-01). Elle değiştirilmiş kayda dokunulmaz.
      const positions = [
        { code: "station-baarn", address: "Stationsplein, Baarn", settlementCode: "1092", longitude: 5.28315, latitude: 52.208647, sourceRef: "weg-18626d807ba522e92b3b8c5ccbabf521" },
        { code: "utrecht-centraal", address: "Stationshal, Utrecht", settlementCode: "3295", longitude: 5.110204, latitude: 52.089547, sourceRef: "weg-ef4012b50e7fd06f8e858856eace4a85" },
        { code: "schiphol", address: "Aankomstpassage, Schiphol", settlementCode: "1618", longitude: 4.761222, latitude: 52.309341, sourceRef: "weg-e651287cee0ea2b4b6896cbeb919d848" },
      ];
      for (const { code, ...position } of positions) {
        await tx.popularPlace.updateMany({ where: { code, latitude: null, revision: 1 }, data: { ...position, source: "PDOK", verifiedAt: new Date(), active: true } });
      }
    },
  ],
  [
    "010-vehicle-base",
    async (tx) => {
      // Boş sürüş için geçici standplaats: doğrulanmış Station Baarn. Gerçek adres araç sayfasından girilir.
      const [place, area] = await Promise.all([tx.popularPlace.findUnique({ where: { code: "station-baarn" } }), tx.serviceArea.findUnique({ where: { code: "baarn" }, select: { id: true } })]);
      if (!place?.latitude || !place.longitude) return;
      await tx.vehicle.updateMany({ where: { baseLatitude: null }, data: { baseLabel: "Station Baarn", baseLatitude: place.latitude, baseLongitude: place.longitude, baseAreaId: area?.id } });
    },
  ],
];

export const seedBaseData = (db: Db) => runSteps(db, STEPS);
