// Uzunköprü Resmi Bayram, Kurtuluş Günü ve Diyanet Dini Günler Takvimi + Kart Üreticisi
import { ImageResponse } from '@vercel/og';
import fs from 'node:fs/promises';
import path from 'node:path';

let cachedAssets = null;

function toArrayBuffer(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

async function loadAssets() {
  if (cachedAssets) return cachedAssets;
  const base = path.join(process.cwd(), 'assets');
  const [f500, f700, f800, fItalic, logoWhiteBuf, bridgeBuf] = await Promise.all([
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-500.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-700.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlusJakartaSans-800.ttf')),
    fs.readFile(path.join(base, 'fonts', 'PlayfairDisplay-Italic.woff')),
    fs.readFile(path.join(base, 'img', 'logo-white.png')),
    fs.readFile(path.join(base, 'img', 'bridge-bg.jpg')),
  ]);
  cachedAssets = {
    fonts: [
      { name: 'PlusJakarta', data: toArrayBuffer(f500), weight: 500, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f700), weight: 700, style: 'normal' },
      { name: 'PlusJakarta', data: toArrayBuffer(f800), weight: 800, style: 'normal' },
      { name: 'PlayfairItalic', data: toArrayBuffer(fItalic), weight: 400, style: 'italic' },
    ],
    logoWhiteUri: `data:image/png;base64,${logoWhiteBuf.toString('base64')}`,
    bridgeUri: `data:image/jpeg;base64,${bridgeBuf.toString('base64')}`,
  };
  return cachedAssets;
}

function h(type, props, ...children) {
  const flat = children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false);
  return {
    type,
    props: {
      ...(props || {}),
      children: flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat,
    },
  };
}

// Sabit Milli, Yerel ve Ulusal Günler (MM-DD)
const FIXED_SPECIAL_DAYS = {
  '01-01': {
    tag: 'YENİ YIL',
    title: 'Mutlu Yıllar\nUzunköprü',
    subtitle: 'Yeni yılın ilçemize, hemşehrilerimize ve tüm ülkemize sağlık, huzur ve bereket getirmesini dileriz.',
    quote: 'Birlik, sağlık ve umut dolu güzel bir yıl dileriz.',
    mood: 'national',
    caption: "Yeni yılın Uzunköprü'müze, bölgemize ve tüm vatandaşlarımıza sağlık, huzur ve bereket getirmesini dileriz. Mutlu yıllar! ✨\n\n#UzunköprüdeYaşam #Uzunköprü #YeniYıl #Edirne",
  },
  '03-18': {
    tag: '18 MART • ÇANAKKALE ZAFERİ',
    title: 'Çanakkale Zaferi ve\nŞehitleri Anma Günü',
    subtitle: '18 Mart 1915 Çanakkale Deniz Zaferi yıl dönümünde Gazi Mustafa Kemal Atatürk ve tüm aziz şehitlerimizi rahmet ve minnetle anıyoruz.',
    quote: 'Ruhları şad, mekânları cennet olsun.',
    mood: 'solemn',
    caption: '18 Mart Çanakkale Zaferi yıl dönümünde başta Gazi Mustafa Kemal Atatürk olmak üzere vatan uğruna can veren tüm aziz şehitlerimizi rahmet, minnet ve saygıyla anıyoruz. 🇹🇷\n\n#UzunköprüdeYaşam #18Mart #ÇanakkaleGeçilmez #Uzunköprü',
  },
  '04-23': {
    tag: '23 NİSAN • MİLLİ BAYRAM',
    title: 'Ulusal Egemenlik ve\nÇocuk Bayramı Kutlu Olsun',
    subtitle: 'Türkiye Büyük Millet Meclisinin açılışının yıl dönümünde Gazi Mustafa Kemal Atatürk’ün çocuklarımıza armağanı 23 Nisan kutlu olsun.',
    quote: 'Egemenlik kayıtsız şartsız milletindir.',
    mood: 'national',
    caption: '23 Nisan Ulusal Egemenlik ve Çocuk Bayramımız kutlu olsun! Başta Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk olmak üzere tüm kahramanlarımızı saygı ve minnetle anıyoruz. 🇹🇷\n\n#UzunköprüdeYaşam #23Nisan #UlusalEgemenlik #Uzunköprü',
  },
  '05-01': {
    tag: '1 MAYIS • EMEK VE DAYANIŞMA',
    title: '1 Mayıs Emek ve\nDayanışma Günü Kutlu Olsun',
    subtitle: 'Alın teri ve emeğiyle ilçemize, tarımımıza ve üretimimize değer katan tüm çalışanların 1 Mayıs Emek ve Dayanışma Günü kutlu olsun.',
    quote: 'Alın teriyle üreten tüm emekçilere saygıyla.',
    mood: 'national',
    caption: "Alın teriyle üreten, Uzunköprü'müze ve ülkemize değer katan tüm işçi ve emekçilerin 1 Mayıs Emek ve Dayanışma Günü kutlu olsun.\n\n#UzunköprüdeYaşam #1Mayıs #EmekVeDayanışma #Uzunköprü",
  },
  '05-19': {
    tag: '19 MAYIS • GENÇLİK VE SPOR',
    title: 'Atatürk’ü Anma, Gençlik\nve Spor Bayramı Kutlu Olsun',
    subtitle: '19 Mayıs 1919’un yıl dönümünde Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk’ü saygı, rahmet ve minnetle anıyoruz.',
    quote: 'Bütün ümidim gençliktedir.',
    mood: 'national',
    caption: '19 Mayıs Atatürk’ü Anma, Gençlik ve Spor Bayramı kutlu olsun! Gazi Mustafa Kemal Atatürk ve silah arkadaşlarını saygı ve minnetle anıyoruz. 🇹🇷\n\n#UzunköprüdeYaşam #19Mayıs #GençlikVeSporBayramı #Uzunköprü',
  },
  '07-15': {
    tag: '15 TEMMUZ • MİLLİ BİRLİK',
    title: '15 Temmuz Demokrasi ve\nMillî Birlik Günü',
    subtitle: 'Vatanın birliği ve demokrasi uğruna can veren aziz şehitlerimizi rahmetle, kahraman gazilerimizi minnet ve şükranla anıyoruz.',
    quote: 'Milletimizin birlik ve beraberliği daim olsun.',
    mood: 'solemn',
    caption: '15 Temmuz Demokrasi ve Millî Birlik Günü’nde aziz şehitlerimizi rahmetle, kahraman gazilerimizi minnet ve saygıyla anıyoruz. 🇹🇷\n\n#UzunköprüdeYaşam #15Temmuz #MillîBirlikGünü #Uzunköprü',
  },
  '08-30': {
    tag: '30 AĞUSTOS • ZAFER BAYRAMI',
    title: '30 Ağustos Zafer\nBayramı Kutlu Olsun',
    subtitle: 'Büyük Taarruz zaferinin yıl dönümünde Gazi Mustafa Kemal Atatürk ve İstiklal Mücadelemizin tüm kahramanlarını saygı ve minnetle anıyoruz.',
    quote: 'Tarihimize altın harflerle yazılan büyük zafer.',
    mood: 'national',
    caption: '30 Ağustos Zafer Bayramımız kutlu olsun! Gazi Mustafa Kemal Atatürk ve aziz şehitlerimizi rahmet, minnet ve saygıyla anıyoruz. 🇹🇷\n\n#UzunköprüdeYaşam #30Ağustos #ZaferBayramı #Uzunköprü',
  },
  '10-29': {
    tag: '29 EKİM • CUMHURİYET BAYRAMI',
    title: 'Cumhuriyet Bayramımız\nKutlu Olsun',
    subtitle: 'Cumhuriyetimizin ilanının yıl dönümünde başta Gazi Mustafa Kemal Atatürk ve silah arkadaşları olmak üzere tüm şehitlerimizi minnetle anıyoruz.',
    quote: 'Yaşasın Türkiye Cumhuriyeti.',
    mood: 'national',
    caption: '29 Ekim Cumhuriyet Bayramımız kutlu olsun! Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk ve tüm kahramanlarımızı saygı, rahmet ve minnetle anıyoruz. 🇹🇷\n\n#UzunköprüdeYaşam #29Ekim #CumhuriyetBayramı #Uzunköprü',
  },
  '11-10': {
    tag: '10 KASIM • ATATÜRK’Ü ANMA',
    title: 'Saygı, Özlem ve\nMinnetle Anıyoruz',
    subtitle: 'Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk’ü ebediyete irtihalinin yıl dönümünde rahmet, saygı ve özlemle anıyoruz.',
    quote: 'Fikirlerin, ilkelerin ve eserlerin daima yaşayacak.',
    mood: 'solemn',
    caption: 'Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk’ü ebediyete irtihalinin yıl dönümünde rahmet, saygı ve derin bir özlemle anıyoruz.\n\n#UzunköprüdeYaşam #10Kasım #Atatürk #Uzunköprü',
  },
  '11-18': {
    tag: '18 KASIM • UZUNKÖPRÜ KURTULUŞU',
    title: 'Uzunköprü’nün Kurtuluş\nGünü Kutlu Olsun',
    subtitle: 'Tarihi Taş Köprümüzün gölgesinde özgürlüğe kavuşan güzel ilçemiz Uzunköprü’nün düşman işgalinden kurtuluşunun yıl dönümü kutlu olsun.',
    quote: 'Özgürlükle, tarihle ve emekle büyüyen şehir: Uzunköprü.',
    mood: 'national',
    caption: "18 Kasım Uzunköprü'müzün düşman işgalinden kurtuluş günü kutlu olsun! Başta Gazi Mustafa Kemal Atatürk ve şehitlerimiz olmak üzere bu toprakları bizlere vatan kılan tüm kahramanları saygı ve rahmetle anıyoruz. 🇹🇷💛\n\n#UzunköprüdeYaşam #18Kasım #UzunköprüKurtuluş #Uzunköprü",
  },
  '11-24': {
    tag: '24 KASIM • ÖĞRETMENLER GÜNÜ',
    title: 'Öğretmenler Günü\nKutlu Olsun',
    subtitle: 'Gelecek nesilleri sabır ve sevgiyle yetiştiren Başöğretmen Gazi Mustafa Kemal Atatürk ve tüm değerli öğretmenlerimizin 24 Kasım Öğretmenler Günü kutlu olsun.',
    quote: 'Fikri hür, vicdanı hür nesillerin mimarlarına saygıyla.',
    mood: 'national',
    caption: "Başöğretmen Gazi Mustafa Kemal Atatürk başta olmak üzere Uzunköprü'müzde ve ülkemizin dört bir yanında görev yapan tüm öğretmenlerimizin 24 Kasım Öğretmenler Günü kutlu olsun.\n\n#UzunköprüdeYaşam #24Kasım #ÖğretmenlerGünü #Uzunköprü",
  },
};

// T.C. Diyanet İşleri Başkanlığı Resmi Dini Günler Takvimi (2026 - 2028)
const RELIGIOUS_SPECIAL_DAYS = {
  '2026-12-10': makeKandil('Regaip Kandili', 'Üç ayların başlangıcı ve Regaip Kandili’nin ilçemize, ülkemize ve tüm İslam âlemine hayırlar getirmesini dileriz.'),
  '2027-01-04': makeKandil('Miraç Kandili', 'Mübarek Miraç Kandili’nin gönüllerimize huzur, hanelerimize bereket getirmesini temenni ederiz.'),
  '2027-01-22': makeKandil('Berat Kandili', 'Berat Kandili’nin birlik, kardeşlik ve muhabbet bağlarımızı güçlendirmesini dileriz.'),
  '2027-02-08': makeReligious('RAMAZAN BAŞLANGICI', 'Hoş Geldin On Bir Ayın\nSultanı Ramazan', 'Rahmet, bereket ve mağfiret ayı Ramazan-ı Şerif’in ilçemize ve tüm hemşehrilerimize hayırlı olmasını dileriz.'),
  '2027-03-05': makeKandil('Kadir Gecesi', 'Bin aydan daha hayırlı mübarek Kadir Gecesi’nin sağlık, barış ve huzura vesile olmasını dileriz.'),
  '2027-03-09': makeBayram('Ramazan Bayramı', 'Ramazan Bayramı’nın Uzunköprü’müze ve tüm vatandaşlarımıza sağlık, mutluluk ve huzur getirmesini dileriz.'),
  '2027-05-16': makeBayram('Kurban Bayramı', 'Mübarek Kurban Bayramı’nın sevdiklerinizle paylaşacağınız bereketli, huzurlu ve sağlıklı günlere vesile olmasını dileriz.'),
  '2027-08-13': makeKandil('Mevlid Kandili', 'Alemlere rahmet olarak gönderilen Peygamber Efendimizin doğum yıl dönümü Mevlid Kandili mübarek olsun.'),
  '2027-12-02': makeKandil('Regaip Kandili', 'Üç ayların feyzini taşıyan Regaip Kandili’nin hanelerimize huzur ve bereket getirmesini dileriz.'),
  '2027-12-24': makeKandil('Miraç Kandili', 'Mübarek Miraç Kandili’nin ilçemize, ülkemize ve tüm İslam âlemine hayırlar getirmesini dileriz.'),
  '2028-01-12': makeKandil('Berat Kandili', 'Mübarek Berat Kandili’nin tüm hemşehrilerimize huzur, sağlık ve bereket getirmesini dileriz.'),
  '2028-01-28': makeReligious('RAMAZAN BAŞLANGICI', 'Hoş Geldin On Bir Ayın\nSultanı Ramazan', 'Rahmet ve bereket ayı Ramazan-ı Şerif’in Uzunköprü’müze hayırlar getirmesini dileriz.'),
  '2028-02-22': makeKandil('Kadir Gecesi', 'Mübarek Kadir Gecesi’nin sağlık, esenlik ve hayırlara vesile olmasını temenni ederiz.'),
  '2028-02-26': makeBayram('Ramazan Bayramı', 'Ramazan Bayramı’nın tüm hemşehrilerimize huzur, mutluluk ve bereket getirmesini dileriz.'),
  '2028-05-05': makeBayram('Kurban Bayramı', 'Mübarek Kurban Bayramı’nın sevdiklerinizle paylaşacağınız sağlık ve huzur dolu günler getirmesini dileriz.'),
  '2028-08-02': makeKandil('Mevlid Kandili', 'Mevlid Kandili’nin birlik, sevgi ve kardeşliğimizi pekiştirmesini temenni ederiz.'),
  '2028-11-23': makeKandil('Regaip Kandili', 'Regaip Kandili’nin hanelerimize huzur, gönüllerimize ferahlık getirmesini dileriz.'),
  '2028-12-13': makeKandil('Miraç Kandili', 'Mübarek Miraç Kandili’nin tüm ilçemize sağlık ve hayırlar getirmesini dileriz.'),
  '2028-12-30': makeKandil('Berat Kandili', 'Mübarek Berat Kandili’nin birlik ve beraberliğimize vesile olmasını dileriz.'),
};

function makeReligious(tag, title, subtitle) {
  return {
    tag,
    title,
    subtitle,
    quote: 'Uzunköprü’de birlik ve bereket daim olsun.',
    mood: 'religious',
    caption: `${title.replace(/\n/g, ' ')}\n\n${subtitle}\n\n#UzunköprüdeYaşam #Uzunköprü #HayırlıGünler #Edirne`,
  };
}

function makeKandil(name, subtitle) {
  return makeReligious(`MÜBAREK KANDİL`, `${name}\nMübarek Olsun`, subtitle);
}

function makeBayram(name, subtitle) {
  return makeReligious(`HAYIRLI BAYRAMLAR`, `${name}nız\nMübarek Olsun`, subtitle);
}

export function getSpecialDayForDate(dateIso) {
  const mmdd = String(dateIso || '').slice(5, 10);
  if (FIXED_SPECIAL_DAYS[mmdd]) return { ...FIXED_SPECIAL_DAYS[mmdd], dateIso };
  if (RELIGIOUS_SPECIAL_DAYS[dateIso]) return { ...RELIGIOUS_SPECIAL_DAYS[dateIso], dateIso };
  return null;
}

const MOODS = {
  national: {
    bgGradient: 'linear-gradient(180deg, #0d2645 0%, #091b33 55%, #071426 100%)',
    heroGradient: 'linear-gradient(180deg, rgba(10, 29, 53, 0.56) 0%, rgba(10, 29, 53, 0.48) 50%, #08182e 100%)',
    accent: '#f4c55e',
    badgeBg: '#c81e2b',
    badgeText: '#ffffff',
  },
  solemn: {
    bgGradient: 'linear-gradient(180deg, #0b121c 0%, #080d14 60%, #05080d 100%)',
    heroGradient: 'linear-gradient(180deg, rgba(8, 12, 20, 0.68) 0%, rgba(8, 12, 20, 0.62) 50%, #080d14 100%)',
    accent: '#e2c478',
    badgeBg: '#1e293b',
    badgeText: '#f1f5f9',
  },
  religious: {
    bgGradient: 'linear-gradient(180deg, #0c2e28 0%, #09221d 55%, #061814 100%)',
    heroGradient: 'linear-gradient(180deg, rgba(10, 40, 34, 0.56) 0%, rgba(10, 40, 34, 0.48) 50%, #09221d 100%)',
    accent: '#f4c55e',
    badgeBg: '#145345',
    badgeText: '#fde68a',
  },
};

export async function renderSpecialDayCardBuffer(specialDay, type = 'post') {
  const assets = await loadAssets();
  const isStory = type === 'story';
  const width = isStory ? 1080 : 1350;
  const height = isStory ? 1920 : 1080;
  const palette = MOODS[specialDay.mood] || MOODS.national;

  const padX = isStory ? 84 : 72;
  const padTop = isStory ? 104 : 62;
  const padBottom = isStory ? 90 : 54;
  const heroH = isStory ? 860 : 520;
  const logoSize = isStory ? 204 : 164;
  const titleLines = String(specialDay.title || '').split('\n').filter(Boolean);

  const element = h(
    'div',
    {
      style: {
        position: 'relative',
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundImage: palette.bgGradient,
        fontFamily: 'PlusJakarta',
        color: '#ffffff',
        overflow: 'hidden',
      },
    },
    h('div', { style: { position: 'absolute', top: 0, left: 0, width, height: 8, backgroundColor: palette.accent } }),
    h(
      'div',
      { style: { position: 'absolute', bottom: 0, left: 0, width, height: heroH, display: 'flex', overflow: 'hidden' } },
      h('img', { src: assets.bridgeUri, width, height: heroH, style: { width, height: heroH, objectFit: 'cover', opacity: specialDay.mood === 'solemn' ? 0.42 : 0.65 } }),
      h('div', { style: { position: 'absolute', inset: 0, width, height: heroH, backgroundImage: palette.heroGradient } })
    ),
    h(
      'div',
      {
        style: {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          height: '100%',
          padding: `${padTop}px ${padX}px ${padBottom}px ${padX}px`,
        },
      },
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%' } },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
          h(
            'div',
            { style: { display: 'flex', fontSize: isStory ? 24 : 20, fontWeight: 800, letterSpacing: '2px', color: palette.accent } },
            "UZUNKÖPRÜ'DE YAŞAM"
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                backgroundColor: palette.badgeBg,
                color: palette.badgeText,
                borderRadius: 8,
                padding: isStory ? '10px 24px' : '8px 20px',
                fontSize: isStory ? 22 : 18,
                fontWeight: 800,
                letterSpacing: '1.5px',
              },
            },
            specialDay.tag
          )
        ),
        h('img', { src: assets.logoWhiteUri, width: logoSize, height: logoSize, style: { width: logoSize, height: logoSize, marginTop: -8 } })
      ),
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: isStory ? 28 : 20, width: '100%', marginBottom: isStory ? 60 : 12 } },
        h('div', { style: { display: 'flex', width: 92, height: 5, backgroundColor: palette.accent } }),
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
          ...titleLines.map((ln) =>
            h('div', { style: { display: 'flex', fontSize: isStory ? 64 : 52, fontWeight: 800, color: '#ffffff', lineHeight: 1.1 } }, ln)
          )
        ),
        h(
          'div',
          { style: { display: 'flex', fontSize: isStory ? 31 : 24, fontWeight: 500, color: '#dbe7f5', lineHeight: 1.45 } },
          specialDay.subtitle
        )
      ),
      h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            borderTop: '1px solid rgba(255,255,255,0.18)',
            paddingTop: isStory ? 28 : 18,
            gap: isStory ? 20 : 12,
          },
        },
        h(
          'div',
          {
            style: {
              display: 'flex',
              fontFamily: 'PlayfairItalic',
              fontStyle: 'italic',
              fontSize: isStory ? 34 : 26,
              color: palette.accent,
            },
          },
          specialDay.quote
        ),
        h(
          'div',
          { style: { display: 'flex', fontSize: isStory ? 22 : 17, fontWeight: 500, color: '#b6cae2' } },
          "Uzunköprü'de Yaşam  •  Bölge Şehir Bülteni"
        )
      )
    )
  );

  const imageResponse = new ImageResponse(element, { width, height, fonts: assets.fonts });
  return Buffer.from(await imageResponse.arrayBuffer());
}
