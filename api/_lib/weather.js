// Uzunköprü (Edirne) canlı hava durumu servisi — Open-Meteo (Ücretsiz, API anahtarsız)
const LAT = 41.2694;
const LON = 26.6861;
const TIMEZONE = 'Europe/Istanbul';

const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const TR_DAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const TR_MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export function describeWmoCode(code) {
  if (code === 0) return { label: 'Açık ve Güneşli', icon: 'sun', theme: 'sunny', emoji: '☀️' };
  if (code === 1) return { label: 'Az Bulutlu', icon: 'partly', theme: 'sunny', emoji: '🌤️' };
  if (code === 2) return { label: 'Parçalı Bulutlu', icon: 'partly', theme: 'cloudy', emoji: '⛅' };
  if (code === 3) return { label: 'Çok Bulutlu', icon: 'cloud', theme: 'cloudy', emoji: '☁️' };
  if (code === 45 || code === 48) return { label: 'Sisli / Puslu', icon: 'fog', theme: 'fog', emoji: '🌫️' };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: 'Çiseleyen Yağmur', icon: 'rain', theme: 'rain', emoji: '🌦️' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: 'Yağmurlu', icon: 'rain', theme: 'rain', emoji: '🌧️' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: 'Kar Yağışlı', icon: 'snow', theme: 'snow', emoji: '❄️' };
  if ([95, 96, 99].includes(code)) return { label: 'Gök Gürültülü Sağanak', icon: 'storm', theme: 'storm', emoji: '⛈️' };
  return { label: 'Parçalı Bulutlu', icon: 'partly', theme: 'cloudy', emoji: '⛅' };
}

function parseIsoDateParts(isoDate) {
  // isoDate: "YYYY-MM-DD"
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return {
    year: y,
    monthName: TR_MONTHS[m - 1],
    day: d,
    dayName: TR_DAYS[dt.getUTCDay()],
    dayShort: TR_DAYS_SHORT[dt.getUTCDay()],
  };
}

function buildAdvice({ maxTemp, minTemp, rainProb, windSpeed, code }) {
  if ([95, 96, 99].includes(code)) {
    return 'Gök gürültülü sağanak bekleniyor; dışarı çıkarken tedbirli olun.';
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return 'Kar yağışı ve buzlanmaya karşı yollarda dikkatli olun, sıkı giyinin.';
  }
  if (rainProb >= 55 || [61, 63, 65, 80, 81, 82].includes(code)) {
    return 'Bugün yağış ihtimali yüksek; şemsiyenizi yanınıza almayı unutmayın.';
  }
  if (minTemp <= 2) {
    return 'Sabah ve akşam saatlerinde ayaz etkili; sıkı giyinmekte fayda var.';
  }
  if (windSpeed >= 28) {
    return 'Trakya rüzgarı bugün oldukça kuvvetli esiyor, rüzgarlık önerilir.';
  }
  if (maxTemp >= 30) {
    return 'Öğle saatlerinde sıcaklık yüksek; bol su içmeyi ve gölgede kalmayı ihmal etmeyin.';
  }
  if (code <= 2 && maxTemp >= 14 && maxTemp <= 27) {
    return 'Tarihi taş köprüde yürüyüş ve çay keyfi için harika bir Uzunköprü havası!';
  }
  return 'Tüm Uzunköprülü hemşehrilerimize huzurlu ve güzel bir gün dileriz.';
}

function buildCaption(weather) {
  const { dateText, current, today, slots, advice } = weather;
  const lines = [
    `🌉 Günaydın Uzunköprü! | ${dateText}`,
    '',
    `${current.emoji} Hava Durumu: ${current.label}`,
    `🌡️ Sıcaklık: ${current.temp}°C (Hissedilen: ${current.feelsLike}°C)`,
    `📈 Gün İçi En Yüksek / En Düşük: ${today.max}°C / ${today.min}°C`,
    `💧 Nem: %${current.humidity}  |  💨 Rüzgar: ${current.wind} km/s  |  ☔ Yağış İhtimali: %${today.rainProb}`,
    '',
    `🕒 Sabah: ${slots[0].temp}°C  •  Öğle: ${slots[1].temp}°C  •  Akşam: ${slots[2].temp}°C`,
    '',
    `💡 ${advice}`,
    '',
    `Uzunköprü'den herkese hayırlı ve bereketli günler dileriz! 💛`,
    '',
    '#Uzunköprü #UzunköprüdeYaşam #UzunköprüHavaDurumu #Edirne #Trakya #TarihiUzunköprü',
  ];
  return lines.join('\n');
}

export async function fetchUzunkopruWeather(opts = {}) {
  const targetHour =
    opts && opts.targetHour !== null && opts.targetHour !== undefined && opts.targetHour !== ''
      ? Number(opts.targetHour)
      : null;

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation_probability` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max` +
    `&timezone=${encodeURIComponent(TIMEZONE)}&forecast_days=4`;

  const response = await fetch(url, {
    headers: { 'User-Agent': 'UzunkoprudeYasam-WeatherBot/1.0' },
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo API hatası: HTTP ${response.status}`);
  }

  const data = await response.json();
  const todayIso = data.daily.time[0];
  const dateParts = parseIsoDateParts(todayIso);

  const currentInfo = describeWmoCode(data.current.weather_code);
  const todayInfo = describeWmoCode(data.daily.weather_code[0]);

  const pickHour = (hourStr, label) => {
    const target = `${todayIso}T${hourStr}:00`;
    const idx = data.hourly.time.indexOf(target);
    const safeIdx = idx >= 0 ? idx : 0;
    const info = describeWmoCode(data.hourly.weather_code[safeIdx]);
    return {
      label,
      time: `${hourStr}:00`,
      temp: Math.round(data.hourly.temperature_2m[safeIdx]),
      rainProb: Math.round(data.hourly.precipitation_probability[safeIdx] ?? 0),
      icon: info.icon,
      emoji: info.emoji,
      condition: info.label,
    };
  };

  const slots = [
    pickHour('09', 'Sabah'),
    pickHour('14', 'Öğle'),
    pickHour('20', 'Akşam'),
  ];

  const nextDays = [1, 2, 3].map((i) => {
    const parts = parseIsoDateParts(data.daily.time[i]);
    const info = describeWmoCode(data.daily.weather_code[i]);
    return {
      iso: data.daily.time[i],
      dayName: parts.dayName,
      dayShort: parts.dayShort,
      dateShort: `${parts.day} ${parts.monthName}`,
      max: Math.round(data.daily.temperature_2m_max[i]),
      min: Math.round(data.daily.temperature_2m_min[i]),
      rainProb: Math.round(data.daily.precipitation_probability_max[i] ?? 0),
      icon: info.icon,
      emoji: info.emoji,
      label: info.label,
    };
  });

  let current = {
    temp: Math.round(data.current.temperature_2m),
    feelsLike: Math.round(data.current.apparent_temperature),
    humidity: Math.round(data.current.relative_humidity_2m),
    wind: Math.round(data.current.wind_speed_10m),
    code: data.current.weather_code,
    ...currentInfo,
  };

  if (Number.isInteger(targetHour) && targetHour >= 0 && targetHour <= 23) {
    const hStr = String(targetHour).padStart(2, '0');
    const hIdx = data.hourly.time.indexOf(`${todayIso}T${hStr}:00`);
    if (hIdx >= 0) {
      const hCode = data.hourly.weather_code[hIdx];
      const hInfo = describeWmoCode(hCode);
      current = {
        temp: Math.round(data.hourly.temperature_2m[hIdx]),
        feelsLike: Math.round(data.hourly.apparent_temperature?.[hIdx] ?? data.hourly.temperature_2m[hIdx]),
        humidity: Math.round(data.hourly.relative_humidity_2m?.[hIdx] ?? data.current.relative_humidity_2m),
        wind: Math.round(data.hourly.wind_speed_10m?.[hIdx] ?? data.current.wind_speed_10m),
        code: hCode,
        ...hInfo,
      };
    }
  }

  const today = {
    iso: todayIso,
    max: Math.round(data.daily.temperature_2m_max[0]),
    min: Math.round(data.daily.temperature_2m_min[0]),
    rainProb: Math.round(data.daily.precipitation_probability_max[0] ?? 0),
    sunrise: (data.daily.sunrise[0] || '').slice(11, 16) || '07:30',
    sunset: (data.daily.sunset[0] || '').slice(11, 16) || '18:00',
    ...todayInfo,
  };

  const advice = buildAdvice({
    maxTemp: today.max,
    minTemp: today.min,
    rainProb: today.rainProb,
    windSpeed: current.wind,
    code: today.code ?? current.code,
  });

  const weather = {
    location: 'Uzunköprü',
    dateIso: todayIso,
    dateText: `${dateParts.day} ${dateParts.monthName} ${dateParts.year} • ${dateParts.dayName}`,
    dateShort: `${dateParts.day} ${dateParts.monthName} ${dateParts.dayName}`,
    current,
    today,
    slots,
    nextDays,
    advice,
  };

  weather.caption = buildCaption(weather);
  return weather;
}

export async function fetchUzunkopruWeeklyWeather() {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max` +
    `&timezone=${encodeURIComponent(TIMEZONE)}&forecast_days=6`;

  const response = await fetch(url, {
    headers: { 'User-Agent': 'UzunkoprudeYasam-WeatherBot/1.0' },
  });
  if (!response.ok) {
    throw new Error(`Open-Meteo haftalık API hatası: HTTP ${response.status}`);
  }

  const data = await response.json();
  const days = [1, 2, 3, 4, 5]
    .filter((i) => data.daily?.time?.[i])
    .map((i) => {
      const parts = parseIsoDateParts(data.daily.time[i]);
      const info = describeWmoCode(data.daily.weather_code[i]);
      return {
        iso: data.daily.time[i],
        dayName: parts.dayName,
        dayShort: parts.dayShort,
        dateShort: `${parts.day} ${parts.monthName.slice(0, 3)}`,
        dateFull: `${parts.day} ${parts.monthName}`,
        max: Math.round(data.daily.temperature_2m_max[i]),
        min: Math.round(data.daily.temperature_2m_min[i]),
        rainProb: Math.round(data.daily.precipitation_probability_max?.[i] ?? 0),
        rainMm: Number((data.daily.precipitation_sum?.[i] ?? 0).toFixed(1)),
        windMax: Math.round(data.daily.wind_speed_10m_max?.[i] ?? 0),
        ...info,
      };
    });

  if (days.length === 0) throw new Error('Haftalık hava verisi boş döndü');

  const minTempWeek = Math.min(...days.map((d) => d.min));
  const maxTempWeek = Math.max(...days.map((d) => d.max));
  const maxRainProb = Math.max(...days.map((d) => d.rainProb));
  const maxWind = Math.max(...days.map((d) => d.windMax));
  const rainyDaysCount = days.filter((d) => d.rainProb >= 45 || d.rainMm >= 1).length;

  const frostStatus =
    minTempWeek <= 1
      ? { title: 'DON RİSKİ', value: `Gece ${minTempWeek}°C'ye Düşebilir`, tone: 'alert' }
      : { title: 'DON RİSKİ', value: `Yok (En düşük ${minTempWeek}°C)`, tone: 'ok' };

  const rainStatus =
    maxRainProb >= 55 || rainyDaysCount >= 2
      ? { title: 'YAĞIŞ DURUMU', value: `${rainyDaysCount} Gün Yağış (%${maxRainProb})`, tone: 'info' }
      : { title: 'YAĞIŞ DURUMU', value: `Az / Parçalı (%${maxRainProb})`, tone: 'warn' };

  const windStatus =
    maxWind >= 30
      ? { title: 'RÜZGÂR & İLAÇLAMA', value: `${maxWind} km/s (Dikkatli Olun)`, tone: 'alert' }
      : { title: 'RÜZGÂR & İLAÇLAMA', value: `Uygun (Maks ${maxWind} km/s)`, tone: 'ok' };

  const first = days[0];
  const last = days[days.length - 1];
  const rangeText = `${first.dateFull} – ${last.dateFull} ${parseIsoDateParts(last.iso).year}`;

  const adviceLines = [];
  if (minTempWeek <= 1) adviceLines.push('Sabah ve gece saatlerinde zirai don/ayaza karşı tedbirli olun.');
  if (rainyDaysCount >= 1 || maxRainProb >= 55) adviceLines.push('Yağışlı günlere göre tarla ve dış mekan planlaması yapılması önerilir.');
  if (maxWind >= 30) adviceLines.push('Kuvvetli rüzgâr saatlerinde zirai ilaçlamadan kaçınılmalıdır.');
  if (adviceLines.length === 0) adviceLines.push('Önümüzdeki 5 gün açık ve sakin geçecek; tarla ve saha çalışmalarına elverişli.');

  const rowsText = days
    .map((d) => `${d.emoji} ${d.dayName} (${d.dateFull}): ${d.max}°C / ${d.min}°C • Yağış %${d.rainProb} • Rüzgâr ${d.windMax} km/s`)
    .join('\n');

  const caption = [
    `🌾 UZUNKÖPRÜ 5 GÜNLÜK HAVA & TARIM TAHMİNİ (${rangeText})`,
    '',
    rowsText,
    '',
    `❄️ Don Riski: ${frostStatus.value}`,
    `🌧️ Yağış Beklentisi: ${rainStatus.value}`,
    `💨 Rüzgâr & İlaçlama: ${windStatus.value}`,
    `💡 ${adviceLines[0]}`,
    '',
    `Tüm üreticilerimize ve hemşehrilerimize bereketli, hayırlı bir hafta dileriz! 💛`,
    '',
    '#UzunköprüdeYaşam #UzunköprüHaftalıkHava #HaftalıkHava #Uzunköprü #Tarım #Trakya',
  ].join('\n');

  return {
    rangeText,
    minTempWeek,
    maxTempWeek,
    days,
    badges: [frostStatus, rainStatus, windStatus],
    advice: adviceLines[0],
    caption,
  };
}
