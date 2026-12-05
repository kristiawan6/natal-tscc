// Event copy in one place. Service names, times and quota live in the database (api/migrations).

export const event = {
  title: "Ibadah Natal Rayon 1i",
  date: "Kamis, 24 Desember 2026",
  venue: "Tamini Square Mall, Lt. 2",
  url: "https://nataltscc.gbiscc.org",
};

/** Joint Christmas of the two Rayon 1i churches. */
export const church = {
  short: "TSCC & SCC",
  name: "Tamini Square City Church & Soho City Church",
  url: "https://gbiscc.org",
  locations: [
    {
      name: "GBI Tamini Square City Church",
      address: ["Tamini Square Mall, Lt. 2", "Jakarta Timur"],
      instagram: { handle: "@gbitscc", url: "https://www.instagram.com/gbitscc/" },
    },
    {
      name: "GBI Soho City Church",
      address: ["Gedung SOHO Pancoran, Lt. UG", "Jl. Letjen M.T. Haryono Kav. 2", "Jakarta Selatan"],
      instagram: { handle: "@soho.citychurch", url: "https://www.instagram.com/soho.citychurch/" },
    },
  ],
  youtube: "https://www.youtube.com/@gbisohopancoran-rayon1i174",
};
