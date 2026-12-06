// TFF hakem raporunun geç işlendiği maçlar için doğrulanmış Mackolik maç detayı yedek tablosu.
// TFF resmi sayfasına goller işlendiğinde sistem otomatik olarak resmi TFF verisini önceliklendirir.
export const VERIFIED_MATCH_FALLBACKS = {
  '373816': {
    homeScore: 0,
    awayScore: 2,
    halfTime: 'İY 0 - 1',
    stadium: 'Ergene Stadı',
    homeScorers: [],
    awayScorers: [
      { name: 'Yusuf Taha Taşkın', detail: "2'", count: 1 },
      { name: 'Yunus Emre Kantar', detail: "66'", count: 1 },
    ],
  },
};
