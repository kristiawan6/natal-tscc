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

/** How to register and come in, shown on the home page and in the "Tata Cara & Ketentuan" popup. */
export const steps = [
  "Tekan \"Daftar Ibadah Natal\" lalu masukkan nomor HP yang aktif.",
  "Isi nama jemaat (maksimal 4 orang) dan email (boleh dikosongkan), lalu pilih jam ibadah.",
  "Setelah berhasil, simpan QR tiket dan bagikan kepada setiap jemaat yang Anda daftarkan.",
  "Saat datang, tunjukkan QR kepada usher di pintu masuk. Lupa membawa QR? Sebutkan nama atau nomor HP kepada usher.",
];

export const rules = [
  "Satu nomor HP untuk satu pendaftaran, maksimal 4 jemaat. Setiap nama harus berbeda.",
  "Satu QR berlaku untuk semua nama dalam pendaftaran; usher mencatat kehadiran setiap nama.",
  "Hadir sesuai jam ibadah yang dipilih. Kursi terbatas sesuai kuota tiap jam ibadah.",
  "QR, ubah atau batal pendaftaran ada di \"Cek Pendaftaran\" dengan nomor HP. Jika mendaftar dengan email, ubah dan batal memerlukan email tersebut.",
  "Mohon hadir apabila sudah mendaftar. Jika berhalangan, batalkan agar kursi dapat dipakai jemaat lain.",
];
