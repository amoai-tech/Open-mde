/** Synthetic fixture matching mde_private.search_rentals, including PostgreSQL decimal strings and updated_at. No live private data. */
export const RENTAL_RPC_ROW = {
  id: "8f1a6f3e-0000-4000-8000-000000000001",
  title: "Furnished two-bedroom in Laureles",
  description: "Tercer piso, ascensor.",
  neighborhood: "Laureles",
  city: "Medellín",
  bedrooms: 2,
  bathrooms: "1.5",
  size_sqm: "78.00",
  furnished: true,
  price_monthly: "3000000.00",
  currency: "COP",
  amenities: ["balcony", "gym"],
  pet_friendly: true,
  latitude: "6.2442000",
  longitude: "-75.5911000",
  source_url: "https://example.com/listing/abc-123",
  image_paths: ["source-review/fincaraiz/8f1a6f3e/1-abc.webp"],
  updated_at: "2026-12-02T17:00:00+00:00",
};

// Synthetic snapshot of PR #78 SearchRentalsOutputSchema at b53e5f929.
// Checked against that exact schema during audit; not automatic drift detection.
// Once the tool lands, its owner should validate this fixture using the imported schema.
// The tool returns a page count, not a global total, and never returns private object keys.
export const RENTAL_TOOL_SEARCH_OUTPUT = {
  listings: [
    {
      listingId: RENTAL_RPC_ROW.id,
      ref: { provider: "mde", kind: "rental", recordId: RENTAL_RPC_ROW.id },
      title: RENTAL_RPC_ROW.title,
      description: RENTAL_RPC_ROW.description,
      neighborhood: RENTAL_RPC_ROW.neighborhood,
      city: RENTAL_RPC_ROW.city,
      bedrooms: RENTAL_RPC_ROW.bedrooms,
      bathrooms: 1.5,
      sizeSqm: 78,
      furnished: true,
      priceMonthly: 3_000_000,
      currency: "COP",
      amenities: RENTAL_RPC_ROW.amenities,
      petFriendly: true,
      location: { latitude: 6.2442, longitude: -75.5911, accuracy: "unknown" },
      sourceUrl: RENTAL_RPC_ROW.source_url,
      photoCount: 1,
      updatedAt: RENTAL_RPC_ROW.updated_at,
    },
  ],
  returned: 1,
  limit: 20,
  filters: {
    neighborhoodSlug: "laureles",
    maxMonthly: 3_000_000,
    currency: "COP",
    minBedrooms: 2,
    furnished: true,
  },
} as const;
