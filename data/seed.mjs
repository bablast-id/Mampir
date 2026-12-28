export const DEFAULT_CENTER = {
  lat: -6.6011922,
  lng: 106.7877284,
  label: 'Sekitar Warung Ibu Ita, Kota Bogor',
};

export function createSeedData() {
  const nowIso = new Date().toISOString();

  const warungs = [
    {
      id: 'w-ibu-ita',
      name: 'Warung Ibu Ita',
      ownerName: 'Ibu Ita',
      ownerStory:
        'Warung warga setempat dengan titik Google Maps asli. Jajan langsung tanpa ongkir dan tanpa potongan komisi.',
      whatsapp: '6281200001001',
      category: 'jajanan',
      emoji: '🍲',
      photoDataUrl: null,
      lat: -6.6011922,
      lng: 106.7877284,
      googleMapsUrl:
        'https://www.google.com/maps/place/Warung+Ibu+Ita/@-6.6011922,106.7877284,19z/data=!3m1!4b1!4m6!3m5!1s0x2e69c586227af2db:0x851d68d2d91851e0!8m2!3d-6.6011922!4d106.7877284!16s%2Fg%2F11gl20nv8m',
      isDummy: false,
      landmark: 'Titik Google Maps Asli · Pasirjaya, Bogor Barat',
      area: 'Bogor Barat, Kota Bogor',
      openHours: '07:00–21:00',
      status: 'open',
      paymentMethods: ['Tunai', 'QRIS'],
      pin: '1234',
      menus: [
        { id: 'm-1', name: 'Nasi Telur / Ayam Rumahan', price: 14000, available: true },
        { id: 'm-2', name: 'Mie Rebus / Goreng + Telur', price: 10000, available: true },
        { id: 'm-3', name: 'Kopi Hitam / Kopi Susu Panas', price: 5000, available: true },
        { id: 'm-4', name: 'Gorengan Hangat & Es Teh Manis', price: 5000, available: true },
      ],
      hiddenGemStories: [],
      sponsorship: null,
      stats: {
        views: 1,
        waClicks: 0,
        directionClicks: 0,
        visitsCount: 0,
        totalReceived: 0,
      },
      createdAt: nowIso,
    },
    {
      id: 'w-dummy-1',
      name: 'Warkop & Gorengan Kang Dedi (Contoh)',
      ownerName: 'Kang Dedi',
      ownerStory:
        'Data contoh warung sekitar (±100 m dari Warung Ibu Ita). Bisa dihapus kapan saja lewat menu Lapak Saya.',
      whatsapp: '6281200001002',
      category: 'minuman',
      emoji: '☕',
      photoDataUrl: null,
      lat: -6.60048,
      lng: 106.78835,
      googleMapsUrl: null,
      isDummy: true,
      landmark: 'Data contoh · ±100 m dari Warung Ibu Ita',
      area: 'Bogor Barat, Kota Bogor',
      openHours: '06:00–20:00',
      status: 'open',
      paymentMethods: ['Tunai'],
      pin: '1234',
      menus: [
        { id: 'm-1', name: 'Kopi Tubruk & Pisang Goreng', price: 7000, available: true },
        { id: 'm-2', name: 'Es Teh Manis Kampung', price: 4000, available: true },
      ],
      hiddenGemStories: [],
      sponsorship: null,
      stats: {
        views: 0,
        waClicks: 0,
        directionClicks: 0,
        visitsCount: 0,
        totalReceived: 0,
      },
      createdAt: nowIso,
    },
  ];

  const visits = [];
  const orders = [];
  const activities = [
    {
      id: 'a-init',
      type: 'new_warung',
      message: 'Warung Ibu Ita aktif dengan titik Google Maps asli (-6.60119, 106.78773) 📍',
      warungId: 'w-ibu-ita',
      createdAt: nowIso,
    },
  ];

  return {
    warungs,
    visits,
    activities,
    orders,
  };
}
