(() => {
/**
 * 105 位女優與 1,500 部作品資料庫（含日文原名、背景劇照對應、官方/搜尋片源連結）
 */

const TRAIT_CATEGORIES = [
  {
    key: 'style',
    label: '外型氣質',
    options: ['偶像甜美', '高冷氣質', '清新自然', '成熟御姐', '混血立體', '辣妹時尚']
  },
  {
    key: 'body',
    label: '身形特色',
    options: ['高挑長腿', '嬌小可愛', '纖細骨感', '豐滿曲線', '健康勻稱']
  },
  {
    key: 'specialty',
    label: '表演專長',
    options: ['演技劇情', '純愛互動', '角色扮演', '華麗企劃', '職場都會']
  },
  {
    key: 'era',
    label: '世代分類',
    options: ['傳奇經典', '中生代主力', '新生代人氣']
  }
];

const STYLE_BACKDROPS = {
  偶像甜美: 'assets/mood-idol.jpg',
  高冷氣質: 'assets/mood-cool.jpg',
  清新自然: 'assets/mood-fresh.jpg',
  成熟御姐: 'assets/mood-mature.jpg',
  混血立體: 'assets/mood-glam.jpg',
  辣妹時尚: 'assets/mood-trendy.jpg'
};

const PALETTES = [
  ['#e11d48', '#881337'],
  ['#db2777', '#701a75'],
  ['#9333ea', '#3b0764'],
  ['#f43f5e', '#9f1239'],
  ['#2563eb', '#1e3a8a'],
  ['#0891b2', '#164e63'],
  ['#d97706', '#78350f'],
  ['#059669', '#064e3b'],
  ['#ea580c', '#7c2d12'],
  ['#7c3aed', '#4c1d95'],
  ['#be123c', '#1e1b4b'],
  ['#0284c7', '#0f172a']
];

function getEra(debutYear) {
  const y = Number(debutYear);
  if (y <= 2015) return '傳奇經典';
  if (y <= 2020) return '中生代主力';
  return '新生代人氣';
}

// [name, jaName, romaji, debut, style, body, specialty, studio, prefix, extraTags]
const RAW_ACTRESSES = [
  ['三上悠亞', '三上悠亜', 'Yua Mikami', '2015', '偶像甜美', '健康勻稱', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['高顏值', '偶像系']],
  ['河北彩伽', '河北彩伽', 'Saika Kawakita', '2018', '高冷氣質', '高挑長腿', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['高顏值', '純愛']],
  ['橋本有菜', '新ありな', 'Arina Hashimoto', '2015', '高冷氣質', '高挑長腿', '職場都會', 'IDEA POCKET', 'IPX', ['美腿', '都會風格']],
  ['桃乃木香奈', '桃乃木かな', 'Kana Momonogi', '2015', '偶像甜美', '嬌小可愛', '角色扮演', 'IDEA POCKET', 'IPX', ['甜美系', '劇情']],
  ['相澤南', '相沢みなみ', 'Minami Aizawa', '2016', '高冷氣質', '纖細骨感', '演技劇情', 'IDEA POCKET', 'IPX', ['演技派', '都會風格']],
  ['明里紬', '明里つむぎ', 'Tsumugi Akari', '2017', '清新自然', '纖細骨感', '職場都會', 'IDEA POCKET', 'IPX', ['氣質系', '職場題材']],
  ['深田詠美', '深田えいみ', 'Eimi Fukada', '2018', '辣妹時尚', '健康勻稱', '角色扮演', 'PREMIUM', 'PRED', ['華麗企劃', '高人氣']],
  ['石川澪', '石川澪', 'Mio Ishikawa', '2021', '清新自然', '纖細骨感', '純愛互動', 'MOODYZ', 'MIDV', ['清新系', '高顏值']],
  ['伊藤舞雪', '伊藤舞雪', 'Mayuki Ito', '2018', '成熟御姐', '豐滿曲線', '華麗企劃', 'kawaii*', 'CAWD', ['氣質系', '演技派']],
  ['楓富愛', '楓ふうあ', 'Fua Kaede', '2021', '高冷氣質', '高挑長腿', '職場都會', 'S1 NO.1 STYLE', 'SSIS', ['美腿', '高挑']],

  ['波多野結衣', '波多野結衣', 'Yui Hatano', '2008', '成熟御姐', '健康勻稱', '演技劇情', 'PREMIUM', 'PRED', ['傳奇代表', '劇情']],
  ['明日花綺羅', '明日花キララ', 'Kirara Asuka', '2007', '辣妹時尚', '豐滿曲線', '華麗企劃', 'S1 NO.1 STYLE', 'SNIS', ['華麗企劃', '高顏值']],
  ['高橋聖子', '高橋しょう子', 'Shoko Takahashi', '2016', '成熟御姐', '豐滿曲線', '華麗企劃', 'MOODYZ', 'MIDE', ['偶像系', '高人氣']],
  ['櫻空桃', '桜空もも', 'Momo Sakura', '2017', '偶像甜美', '豐滿曲線', '純愛互動', 'IDEA POCKET', 'IPX', ['甜美系', '高顏值']],
  ['小宵虎南', '小宵こなん', 'Konan Koyoi', '2021', '成熟御姐', '豐滿曲線', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['高挑', '華麗企劃']],
  ['涼森玲夢', '涼森れむ', 'Remu Suzumori', '2019', '清新自然', '健康勻稱', '純愛互動', 'PRESTIGE', 'ABW', ['清新系', '高顏值']],
  ['八掛海', '八掛うみ', 'Umi Yatsugake', '2020', '清新自然', '纖細骨感', '純愛互動', 'PRESTIGE', 'ABW', ['純愛', '清新系']],
  ['七澤米亞', '七沢みあ', 'Mia Nanasawa', '2017', '偶像甜美', '嬌小可愛', '角色扮演', 'MOODYZ', 'MIDV', ['甜美系', '偶像系', '七澤米雅']],
  ['葵司', '葵つかさ', 'Tsukasa Aoi', '2010', '高冷氣質', '健康勻稱', '演技劇情', 'S1 NO.1 STYLE', 'SSIS', ['氣質系', '演技派']],
  ['吉高寧寧', '吉高寧々', 'Nene Yoshitaka', '2017', '清新自然', '纖細骨感', '演技劇情', 'FALENO', 'FSDSS', ['氣質系', '劇情']],

  ['天使萌', '天使もえ', 'Moe Amatsuka', '2014', '偶像甜美', '纖細骨感', '純愛互動', 'FALENO', 'FSDSS', ['偶像系', '甜美系']],
  ['架乃由羅', '架乃ゆら', 'Yura Kano', '2017', '清新自然', '嬌小可愛', '演技劇情', 'S1 NO.1 STYLE', 'SSIS', ['清新系', '劇情']],
  ['夢乃愛華', '夢乃あいか', 'Aika Yumeno', '2013', '成熟御姐', '豐滿曲線', '職場都會', 'S1 NO.1 STYLE', 'SSIS', ['氣質系', '劇情']],
  ['鷲尾芽衣', '鷲尾めい', 'Mei Washio', '2019', '高冷氣質', '豐滿曲線', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['高挑', '華麗企劃']],
  ['凪光', '凪ひかる', 'Hikaru Nagi', '2020', '高冷氣質', '豐滿曲線', '華麗企劃', 'S1 NO.1 STYLE', 'SONE', ['高顏值', '氣質系']],
  ['瀨戶環奈', '瀬戸環奈', 'Kanna Seto', '2025', '高冷氣質', '高挑長腿', '華麗企劃', 'S1 NO.1 STYLE', 'SONE', ['高顏值', '高挑']],
  ['美谷朱音', '美谷朱音', 'Akane Mitani', '2017', '辣妹時尚', '健康勻稱', '演技劇情', 'DAS', 'DASS', ['演技派', '都會風格']],
  ['山岸逢花', '山岸あや花', 'Aika Yamagishi', '2017', '高冷氣質', '纖細骨感', '職場都會', 'PREMIUM', 'PRED', ['氣質系', '職場題材']],
  ['希島愛理', '希島あいり', 'Airi Kijima', '2012', '高冷氣質', '纖細骨感', '職場都會', 'IDEA POCKET', 'IPX', ['氣質系', '都會風格']],
  ['楓可憐', '楓カレン', 'Karen Kaede', '2018', '高冷氣質', '纖細骨感', '演技劇情', 'IDEA POCKET', 'IPX', ['高顏值', '劇情']],

  ['松本一香', '松本いちか', 'Ichika Matsumoto', '2019', '偶像甜美', '嬌小可愛', '角色扮演', 'MOODYZ', 'MIDV', ['甜美系', '清新系']],
  ['倉本菫', '倉本すみれ', 'Sumire Kuramoto', '2021', '清新自然', '嬌小可愛', '純愛互動', 'MOODYZ', 'MIDV', ['純愛', '甜美系']],
  ['白桃華', '白桃はな', 'Hana Shirato', '2020', '偶像甜美', '嬌小可愛', '純愛互動', 'MOODYZ', 'MIDV', ['甜美系', '高顏值']],
  ['宮下玲奈', '宮下玲奈', 'Rena Miyashita', '2022', '清新自然', '纖細骨感', '純愛互動', 'MOODYZ', 'MIDV', ['清新系', '高顏值']],
  ['七森莉莉', '七ツ森りり', 'Riri Nanatsumori', '2020', '混血立體', '健康勻稱', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['高顏值', '都會風格']],
  ['安齋拉拉', '安齋らら', 'Rara Anzai', '2013', '高冷氣質', '豐滿曲線', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['傳奇代表', '高顏值']],
  ['奧田咲', '奥田咲', 'Saki Okuda', '2011', '成熟御姐', '豐滿曲線', '演技劇情', 'S1 NO.1 STYLE', 'SSIS', ['氣質系', '劇情']],
  ['小島南', '小島みなみ', 'Minami Kojima', '2011', '偶像甜美', '嬌小可愛', '純愛互動', 'S1 NO.1 STYLE', 'SSIS', ['甜美系', '偶像系']],
  ['星宮一花', '星宮一花', 'Ichika Hoshimiya', '2018', '高冷氣質', '高挑長腿', '職場都會', 'S1 NO.1 STYLE', 'SSIS', ['美腿', '高挑']],
  ['三宮椿', '三宮つばき', 'Tsubaki Sannomiya', '2020', '高冷氣質', '豐滿曲線', '演技劇情', 'S1 NO.1 STYLE', 'SSIS', ['演技派', '劇情']],

  ['小野六花', '小野六花', 'Rikka Ono', '2020', '偶像甜美', '嬌小可愛', '純愛互動', 'MOODYZ', 'MIDV', ['清新系', '甜美系']],
  ['神宮寺奈緒', '神宮寺ナオ', 'Nao Jinguji', '2017', '成熟御姐', '健康勻稱', '演技劇情', 'MADONNA', 'JUQ', ['演技派', '劇情']],
  ['水戶香奈', '水戸かな', 'Kana Mito', '2017', '成熟御姐', '纖細骨感', '演技劇情', 'MADONNA', 'JUQ', ['氣質系', '劇情']],
  ['白石茉莉奈', '白石茉莉奈', 'Marina Shiraishi', '2013', '成熟御姐', '豐滿曲線', '純愛互動', 'SOD CREATE', 'STARS', ['氣質系', '純愛']],
  ['紗倉真菜', '紗倉まな', 'Mana Sakura', '2012', '偶像甜美', '嬌小可愛', '演技劇情', 'SOD CREATE', 'STARS', ['演技派', '偶像系']],
  ['小倉由菜', '小倉由菜', 'Yuna Ogura', '2017', '清新自然', '健康勻稱', '純愛互動', 'SOD CREATE', 'STARS', ['清新系', '純愛']],
  ['唯井真尋', '唯井まひろ', 'Mahiro Tadai', '2018', '清新自然', '嬌小可愛', '純愛互動', 'SOD CREATE', 'STARS', ['清新系', '甜美系']],
  ['本庄鈴', '本庄鈴', 'Suzu Honjo', '2018', '高冷氣質', '高挑長腿', '演技劇情', 'SOD CREATE', 'STARS', ['高顏值', '氣質系']],
  ['青空光', '青空ひかり', 'Hikari Aozora', '2019', '清新自然', '健康勻稱', '純愛互動', 'SOD CREATE', 'STARS', ['清新系', '純愛']],
  ['神木麗', '神木麗', 'Rei Kamiki', '2022', '高冷氣質', '高挑長腿', '華麗企劃', 'SOD CREATE', 'STARS', ['高顏值', '高挑']],

  ['戀渕桃奈', '恋渕ももな', 'Momona Koibuchi', '2022', '偶像甜美', '豐滿曲線', '純愛互動', 'SOD CREATE', 'STARS', ['甜美系', '高人氣']],
  ['MINAMO', 'MINAMO', 'MINAMO', '2021', '辣妹時尚', '健康勻稱', '華麗企劃', 'SOD CREATE', 'STARS', ['都會風格', '高顏值']],
  ['天宮花南', '天宮花南', 'Kanan Amamiya', '2021', '辣妹時尚', '健康勻稱', '職場都會', 'SOD CREATE', 'STARS', ['都會風格', '職場題材']],
  ['小湊四葉', '小湊よつ葉', 'Yotsuha Kominato', '2022', '偶像甜美', '嬌小可愛', '華麗企劃', 'SOD CREATE', 'STARS', ['偶像系', '甜美系']],
  ['星乃莉子', '星乃莉子', 'Riko Hoshino', '2022', '清新自然', '健康勻稱', '純愛互動', 'SOD CREATE', 'STARS', ['清新系', '純愛']],
  ['新木希空', '新木希空', 'Noa Araki', '2023', '清新自然', '纖細骨感', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['清新系', '高顏值']],
  ['未步奈奈', '未歩なな', 'Nana Miho', '2022', '偶像甜美', '嬌小可愛', '角色扮演', 'S1 NO.1 STYLE', 'SSIS', ['甜美系', '偶像系']],
  ['miru', 'miru', 'miru', '2018', '辣妹時尚', '纖細骨感', '演技劇情', 'S1 NO.1 STYLE', 'SSIS', ['演技派', '都會風格']],
  ['山手梨愛', '山手梨愛', 'Ria Yamate', '2021', '高冷氣質', '高挑長腿', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['高挑', '華麗企劃']],
  ['河北彩鈴', '河北彩鈴', 'Sari Kawakita', '2023', '清新自然', '健康勻稱', '純愛互動', 'MOODYZ', 'MIDV', ['清新系', '純愛']],

  ['櫻萌子', '桜もこ', 'Moko Sakura', '2018', '偶像甜美', '嬌小可愛', '角色扮演', 'kawaii*', 'CAWD', ['偶像系', '甜美系']],
  ['日向真凛', 'ひなたまりん', 'Marin Hinata', '2019', '混血立體', '高挑長腿', '華麗企劃', 'S1 NO.1 STYLE', 'SSIS', ['美腿', '高挑']],
  ['加美杏奈', '加美杏奈', 'Anna Kami', '2020', '高冷氣質', '纖細骨感', '演技劇情', 'IDEA POCKET', 'IPX', ['氣質系', '演技派']],
  ['西宮夢', '西宮ゆめ', 'Yume Nishimiya', '2016', '高冷氣質', '纖細骨感', '職場都會', 'IDEA POCKET', 'IPX', ['都會風格', '職場題材']],
  ['二葉惠麻', '二葉エマ', 'Ema Futaba', '2020', '清新自然', '嬌小可愛', '純愛互動', 'IDEA POCKET', 'IPX', ['清新系', '純愛']],
  ['長濱蜜璃', '長浜みつり', 'Mitsuri Nagahama', '2023', '偶像甜美', '豐滿曲線', '華麗企劃', 'IDEA POCKET', 'IPZZ', ['高顏值', '華麗企劃']],
  ['役野滿里奈', '役野満里奈', 'Marina Yakuno', '2023', '成熟御姐', '豐滿曲線', '純愛互動', 'IDEA POCKET', 'IPZZ', ['氣質系', '純愛']],
  ['古川穗花', '古川ほのか', 'Honoka Furukawa', '2022', '清新自然', '嬌小可愛', '純愛互動', 'IDEA POCKET', 'IPZZ', ['清新系', '甜美系']],
  ['美乃雀', '美乃すずめ', 'Suzume Mino', '2019', '成熟御姐', '高挑長腿', '職場都會', 'FALENO', 'FSDSS', ['高挑', '氣質系']],
  ['本鄉愛', '本郷愛', 'Ai Hongo', '2020', '偶像甜美', '豐滿曲線', '純愛互動', 'S1 NO.1 STYLE', 'SSIS', ['甜美系', '高人氣']],

  ['藤井蘭蘭', '藤井蘭々', 'Ranran Fujii', '2022', '辣妹時尚', '高挑長腿', '華麗企劃', 'MOODYZ', 'MIDV', ['高挑', '都會風格']],
  ['八木奈奈', '八木奈々', 'Nana Yagi', '2019', '清新自然', '健康勻稱', '演技劇情', 'MOODYZ', 'MIDV', ['演技派', '清新系']],
  ['中山文香', '中山ふみか', 'Fumika Nakayama', '2019', '成熟御姐', '豐滿曲線', '純愛互動', 'MOODYZ', 'MIDV', ['氣質系', '純愛']],
  ['葵伊吹', '葵いぶき', 'Ibuki Aoi', '2021', '辣妹時尚', '健康勻稱', '角色扮演', 'MOODYZ', 'MIDV', ['都會風格', '高人氣']],
  ['新井里真', '新井リマ', 'Rima Arai', '2021', '辣妹時尚', '健康勻稱', '角色扮演', 'MOODYZ', 'MIDV', ['甜美系', '都會風格']],
  ['石原希望', '石原希望', 'Nozomi Ishihara', '2020', '偶像甜美', '健康勻稱', '演技劇情', 'MOODYZ', 'MIDV', ['演技派', '甜美系']],
  ['木下日葵', '木下ひまり', 'Himari Kinoshita', '2020', '高冷氣質', '高挑長腿', '職場都會', 'PREMIUM', 'PRED', ['美腿', '高挑']],
  ['森澤佳奈', '森沢かな', 'Kana Morisawa', '2012', '成熟御姐', '高挑長腿', '演技劇情', 'MADONNA', 'JUQ', ['演技派', '職場題材']],
  ['篠田優', '篠田ゆう', 'Yu Shinoda', '2010', '成熟御姐', '健康勻稱', '演技劇情', 'PREMIUM', 'PRED', ['演技派', '都會風格']],
  ['JULIA', 'JULIA', 'JULIA', '2010', '混血立體', '豐滿曲線', '華麗企劃', 'MOODYZ', 'MIDV', ['傳奇代表', '華麗企劃']],

  ['大槻響', '大槻ひびき', 'Hibiki Otsuki', '2008', '辣妹時尚', '健康勻稱', '演技劇情', 'PREMIUM', 'PRED', ['傳奇代表', '演技派']],
  ['上原亞衣', '上原亜衣', 'Ai Uehara', '2011', '偶像甜美', '嬌小可愛', '角色扮演', 'MOODYZ', 'MIDE', ['傳奇代表', '角色扮演']],
  ['麻美由真', '麻美ゆま', 'Yuma Asami', '2005', '成熟御姐', '健康勻稱', '華麗企劃', 'S1 NO.1 STYLE', 'SOE', ['傳奇代表', '演技派']],
  ['蒼井空', '蒼井そら', 'Sora Aoi', '2002', '偶像甜美', '健康勻稱', '純愛互動', 'S1 NO.1 STYLE', 'SOE', ['傳奇代表', '偶像系']],
  ['吉澤明步', '吉沢明歩', 'Akiho Yoshizawa', '2003', '高冷氣質', '纖細骨感', '演技劇情', 'S1 NO.1 STYLE', 'SOE', ['傳奇代表', '氣質系']],
  ['小澤瑪利亞', '小澤マリア', 'Maria Ozawa', '2005', '混血立體', '健康勻稱', '華麗企劃', 'S1 NO.1 STYLE', 'SOE', ['傳奇代表', '高顏值']],
  ['瀧澤蘿拉', '滝澤ローラ', 'Rola Takizawa', '2012', '混血立體', '纖細骨感', '華麗企劃', 'PRESTIGE', 'ABP', ['高顏值', '華麗企劃']],
  ['鈴村愛里', '鈴村あいり', 'Airi Suzumura', '2013', '清新自然', '纖細骨感', '純愛互動', 'PRESTIGE', 'ABP', ['清新系', '純愛']],
  ['園田美櫻', '園田みおん', 'Mion Sonoda', '2016', '高冷氣質', '豐滿曲線', '華麗企劃', 'PRESTIGE', 'ABP', ['氣質系', '華麗企劃']],
  ['有村希', '有村のぞみ', 'Nozomi Arimura', '2018', '偶像甜美', '健康勻稱', '角色扮演', 'PRESTIGE', 'ABW', ['甜美系', '角色扮演']],

  ['流川夕', '流川夕', 'Yu Rukawa', '2021', '高冷氣質', '纖細骨感', '職場都會', 'PRESTIGE', 'ABW', ['氣質系', '都會風格']],
  ['野野浦暖', '野々浦暖', 'Non Nono', '2019', '清新自然', '纖細骨感', '純愛互動', 'PRESTIGE', 'ABW', ['清新系', '純愛']],
  ['七嶋舞', '七嶋舞', 'Mai Nanashima', '2021', '清新自然', '纖細骨感', '純愛互動', 'PRESTIGE', 'ABW', ['清新系', '高顏值']],
  ['河合明日菜', '河合あすな', 'Asuna Kawai', '2018', '偶像甜美', '豐滿曲線', '純愛互動', 'PRESTIGE', 'ABW', ['甜美系', '純愛']],
  ['松岡鈴', '松岡すず', 'Suzu Matsuoka', '2019', '成熟御姐', '健康勻稱', '職場都會', 'PRESTIGE', 'ABW', ['氣質系', '職場題材']],
  ['金松季步', '金松季歩', 'Kiho Kanematsu', '2024', '成熟御姐', '健康勻稱', '華麗企劃', 'S1 NO.1 STYLE', 'SONE', ['高顏值', '偶像系']],
  ['田野憂', '田野憂', 'Yu Tano', '2024', '清新自然', '豐滿曲線', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['清新系', '高人氣']],
  ['榊原萌', '榊原萌', 'Moe Sakakibara', '2024', '偶像甜美', '嬌小可愛', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['甜美系', '偶像系']],
  ['早坂姬', '早坂ひめ', 'Hime Hayasaka', '2024', '偶像甜美', '健康勻稱', '華麗企劃', 'S1 NO.1 STYLE', 'SONE', ['甜美系', '清新系']],
  ['村上悠華', '村上悠華', 'Yuka Murakami', '2023', '清新自然', '高挑長腿', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['高挑', '清新系']],

  ['五條戀', '五条恋', 'Ren Gojo', '2023', '成熟御姐', '豐滿曲線', '華麗企劃', 'S1 NO.1 STYLE', 'SONE', ['高顏值', '華麗企劃']],
  ['櫻乃莉乃', '桜乃りの', 'Rino Sakurano', '2024', '清新自然', '纖細骨感', '純愛互動', 'IDEA POCKET', 'IPZZ', ['清新系', '純愛']],
  ['百田光希', '百田光希', 'Mitsuki Momota', '2023', '成熟御姐', '豐滿曲線', '華麗企劃', 'MOODYZ', 'MIDV', ['華麗企劃', '高人氣']],
  ['塔乃花鈴', '塔乃花鈴', 'Karin Tono', '2024', '偶像甜美', '嬌小可愛', '角色扮演', 'MOODYZ', 'MIDV', ['甜美系', '角色扮演']],
  ['白岩冬花', '白岩冬花', 'Fuyuka Shiraiwa', '2024', '高冷氣質', '高挑長腿', '職場都會', 'IDEA POCKET', 'IPZZ', ['氣質系', '高挑']],

  // 使用者備忘錄新增名單（25 位）
  ['香水純', '香水じゅん', 'Jun Kasui', '2021', '清新自然', '纖細骨感', '純愛互動', 'S1 NO.1 STYLE', 'SSIS', ['清新系', '高顏值', '備忘錄精選']],
  ['白上咲花', '白上咲花', 'Emika Shirakami', '2024', '高冷氣質', '高挑長腿', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['高顏值', '高挑', '備忘錄精選']],
  ['宮島芽衣', '宮島めい', 'Mei Miyajima', '2020', '偶像甜美', '纖細骨感', '演技劇情', 'SOD CREATE', 'STARS', ['甜美系', '演技派', '備忘錄精選']],
  ['彩月七緒', '彩月七緒', 'Nao Satsuki', '2024', '清新自然', '豐滿曲線', '純愛互動', 'MOODYZ', 'MIDV', ['清新系', '高顏值', '備忘錄精選']],
  ['純白彩永', '純白彩永', 'Sae Mashiro', '2024', '清新自然', '高挑長腿', '純愛互動', 'MOODYZ', 'MIDA', ['清新系', '高挑', '備忘錄精選']],
  ['栗山莉緒', '栗山莉緒', 'Rio Kuriyama', '2020', '成熟御姐', '健康勻稱', '演技劇情', 'MADONNA', 'JUQ', ['氣質系', '演技派', '備忘錄精選']],
  ['兒玉七海', '児玉七海', 'Nanami Kodama', '2022', '清新自然', '纖細骨感', '純愛互動', 'S1 NO.1 STYLE', 'SSIS', ['清新系', '純愛', '備忘錄精選']],
  ['雛乃花音', '雛乃花音', 'Kanon Hinano', '2024', '偶像甜美', '健康勻稱', '角色扮演', 'IDEA POCKET', 'IPZZ', ['甜美系', '偶像系', '備忘錄精選']],
  ['森日向子', '森日向子', 'Hinako Mori', '2020', '辣妹時尚', '高挑長腿', '職場都會', 'PREMIUM', 'PRED', ['美腿', '高挑', '備忘錄精選']],
  ['佐佐木紗希', '佐々木さき', 'Saki Sasaki', '2023', '偶像甜美', '嬌小可愛', '角色扮演', 'IDEA POCKET', 'IPZZ', ['甜美系', '佐佐木佐木', '備忘錄精選']],
  ['楪可憐', '楪カレン', 'Karen Yuzuriha', '2021', '辣妹時尚', '豐滿曲線', '華麗企劃', 'PREMIUM', 'PRED', ['高顏值', '高人氣', '備忘錄精選']],
  ['小笠原菜乃', '小笠原菜乃', 'Nano Ogasawara', '2025', '清新自然', '豐滿曲線', '純愛互動', 'MOODYZ', 'MIDA', ['清新系', '高顏值', '備忘錄精選']],
  ['山田玲奈', '山田鈴奈', 'Rena Yamada', '2024', '清新自然', '嬌小可愛', '純愛互動', 'kawaii*', 'CAWD', ['清新系', '甜美系', '備忘錄精選']],
  ['女神純', '女神ジュン', 'Jun Megami', '2023', '高冷氣質', '豐滿曲線', '華麗企劃', 'FALENO', 'FNS', ['高顏值', '華麗企劃', '備忘錄精選']],
  ['春陽萌花', '春陽モカ', 'Moka Haruhi', '2024', '辣妹時尚', '豐滿曲線', '角色扮演', 'MOODYZ', 'MIDV', ['都會風格', '高人氣', '備忘錄精選']],
  ['白田麻衣', '白田まい', 'Mai Shirata', '2024', '偶像甜美', '纖細骨感', '純愛互動', 'MOODYZ', 'MIDA', ['甜美系', '清新系', '備忘錄精選']],
  ['齊藤亞馬里', '斎藤あみり', 'Amiri Saito', '2019', '辣妹時尚', '健康勻稱', '角色扮演', 'PRESTIGE', 'ABW', ['都會風格', '甜美系', '備忘錄精選']],
  ['林芽依', '林芽依', 'Mei Hayashi', '2024', '清新自然', '纖細骨感', '純愛互動', 'kawaii*', 'CAWD', ['清新系', '純愛', '備忘錄精選']],
  ['淺野心', '浅野こころ', 'Kokoro Asano', '2023', '偶像甜美', '纖細骨感', '純愛互動', 'S1 NO.1 STYLE', 'SONE', ['清新系', '甜美系', '備忘錄精選']],
  ['黑川堇', '黒川すみれ', 'Sumire Kurokawa', '2018', '成熟御姐', '高挑長腿', '演技劇情', 'MADONNA', 'JUQ', ['美腿', '演技派', '備忘錄精選']],
  ['三佳詩', '三佳詩', 'Uta Miyoshi', '2025', '清新自然', '健康勻稱', '純愛互動', 'PRESTIGE', 'ABF', ['清新系', '高顏值', '備忘錄精選']],
  ['有岡美羽', '有岡みう', 'Miu Arioka', '2019', '成熟御姐', '豐滿曲線', '角色扮演', 'PREMIUM', 'PRED', ['高人氣', '角色扮演', '備忘錄精選']],
  ['沙月芽衣', '沙月芽衣', 'Mei Satsuki', '2020', '偶像甜美', '豐滿曲線', '純愛互動', 'kawaii*', 'CAWD', ['甜美系', '純愛', '備忘錄精選']],
  ['通野未帆', '通野未帆', 'Miho Tono', '2013', '成熟御姐', '健康勻稱', '演技劇情', 'MADONNA', 'JUQ', ['演技派', '氣質系', '備忘錄精選']],
  ['藍芽水月', '藍芽みずき', 'Mizuki Aime', '2019', '清新自然', '纖細骨感', '演技劇情', 'kawaii*', 'CAWD', ['清新系', '演技派', '備忘錄精選']]
];

const ACTRESSES = RAW_ACTRESSES.map((row, idx) => {
  const [name, jaName, romaji, debut, style, body, specialty, studio, prefix, extraTags] = row;
  const era = getEra(debut);
  const id = `act-${String(idx + 1).padStart(3, '0')}`;
  const accent = PALETTES[idx % PALETTES.length];
  const backdrop = STYLE_BACKDROPS[style] || 'assets/mood-idol.jpg';
  const tags = Array.from(new Set([style, body, specialty, era, ...extraTags]));
  return {
    id,
    name,
    jaName,
    romaji,
    debut,
    studio,
    prefix,
    backdrop,
    traits: { style, body, specialty, era },
    tags,
    accent,
    links: {
      watchSearch: `https://www.google.com/search?q=${encodeURIComponent(`${jaName} ${studio} 作品`)}`,
      fanza: `https://www.dmm.co.jp/digital/videoa/-/list/search/=/?searchstr=${encodeURIComponent(jaName)}`,
      photos: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${jaName} ${name}`)}`,
      wiki: `https://zh.wikipedia.org/wiki/${encodeURIComponent(name)}`
    },
    bio: `${style}・${body}・${specialty}（${studio}）`
  };
});

const ALL_TAGS = [
  '偶像甜美',
  '高冷氣質',
  '清新自然',
  '成熟御姐',
  '混血立體',
  '辣妹時尚',
  '高挑長腿',
  '嬌小可愛',
  '纖細骨感',
  '豐滿曲線',
  '健康勻稱',
  '演技劇情',
  '純愛互動',
  '角色扮演',
  '華麗企劃',
  '職場都會',
  '高顏值',
  '美腿'
];

const TITLE_PARTS = {
  演技劇情: {
    scenes: ['深夜雨幕下', '微醺紅酒夜', '記憶十字路口', '末班車月台', '老城咖啡館', '秘密公寓裡', '黃昏落地窗前', '冬夜暖爐旁', '梅雨季午後', '霓虹街角'],
    themes: ['未完的雙人劇本', '成熟大人的告白', '交錯的情感張力', '悄悄升溫的距離', '失眠夜的悄悄話', '命運重逢的瞬間', '無法言說的心動', '細膩溫柔的陪伴'],
    editions: ['完整劇情篇', '導演剪輯版', '深度演技特輯', '沉浸視角收錄', '年度代表作', '精裝紀念版']
  },
  純愛互動: {
    scenes: ['雨後微光午後', '盛夏海風沙灘', '溫泉小鎮旅宿', '放學後圖書館', '櫻花紛飛小徑', '週日晨光臥室', '夕陽河堤步道', '星空露營之夜', '初雪玻璃屋', '寧靜林間木屋'],
    themes: ['兩人獨處的物語', '初戀般的透明感', '溫柔治癒的日常', '只屬於你的約會', '心跳加速的近距離', '甜蜜滿分週末旅行', '無可取代的溫柔', '暖心系戀人時光'],
    editions: ['純愛特別篇', '第一視角沉浸版', '高畫質典藏作', '自然光影特輯', '女友感完全收錄', '療癒精選集']
  },
  角色扮演: {
    scenes: ['百變甜心劇場', '午夜變裝派對', '糖果色夢境屋', '秘密攝影棚', '奇幻主題套房', '星光更衣室', '幻想情境舞台', '派對霓虹包廂', '專屬造型沙龍', '跨次元遊樂園'],
    themes: ['五種幻想情境', '專屬造型變身秀', '多變風格互動篇', '反差萌魅力全開', '驚喜連連特別企劃', '夢幻服裝完全演繹', '視覺系百變挑戰', '趣味情境短篇集'],
    editions: ['豪華企劃版', '多套造型收錄', '粉絲票選特輯', '限定收藏篇', '4K 細節呈現', '特別驚喜版']
  },
  華麗企劃: {
    scenes: ['星光夜幕天台', '金色黃昏宴會廳', '頂級摩天套房', '璀璨舞台之後', '私人海景別墅', '紅毯霓虹光影', '極致藝術攝影棚', '奢華郵輪甲板', '水晶燈光大廳', '夢幻泳池畔'],
    themes: ['豪華紀念大企劃', '極致光影藝術篇', '高規格電影運鏡', '視覺美學巔峰作', '自信魅力完全釋放', '年度旗艦單體作', '夢幻氛圍沉浸體驗', '全明星規格打造'],
    editions: ['旗艦紀念版', '超高畫質特別篇', '年度大賞入選作', '豪華加長收錄', '美學典藏版', '周年感謝祭']
  },
  職場都會: {
    scenes: ['深夜高樓辦公室', '都會霓虹酒廊', '商務出差飯店', '咖啡廳二樓包廂', '時尚雜誌攝影棚', '加班後的會議室', '摩登頂樓公寓', '晨間通勤列車', '精品展演空間', '都會夜景陽台'],
    themes: ['溫柔前輩的指導', '秘密提案的夜晚', '高跟鞋與黑絲絨', '俐落自信的反差感', '下班後的專屬約定', '成熟優雅的都會戀曲', '時尚名模私密特輯', '職場心動瞬間'],
    editions: ['都會特別企劃', '職場戀愛篇', '摩登視覺特輯', '質感單體作', '人氣系列新作', '完全收錄版']
  }
};

const SUMMARY_TEMPLATES = {
  演技劇情: [
    '紮實劇本與細膩情感層次，呈現深夜特有的感性張力。',
    '電影級敘事節奏，展現深厚演技與迷人反差。',
    '一鏡到底沉浸氛圍，適合靜心品味每一段細節。'
  ],
  純愛互動: [
    '自然光影與柔和運鏡，呈現充滿溫度的兩人日常浪漫。',
    '滿滿治癒感與真實互動，彷彿置身愜意週末約會。',
    '明亮清透色調搭配溫柔聲線，令人一再重溫的純愛作。'
  ],
  角色扮演: [
    '多套風格迥異造型與情境短篇，節奏輕快充滿驚喜。',
    '從甜美可愛到個性時尚一次滿足，展現百變魅力。',
    '高完成度主題佈景與服裝搭配，趣味沉浸感十足。'
  ],
  華麗企劃: [
    '高規格電影燈光與流暢剪輯，視覺張力十足的代表作。',
    '頂級攝影團隊與華麗場景配置，將氣場與美感推向極致。',
    '專為高畫質鑑賞打造的視覺饗宴，質感與紀念價值兼具。'
  ],
  職場都會: [
    '現代都市美學搭配精緻服裝，展現俐落時尚與溫柔反差。',
    '細膩描寫都會浪漫邂逅，兼具成熟韻味與流暢節奏。',
    '雜誌大片般的俐落構圖，專為喜愛質感都會題材打造。'
  ]
};

const EXTRA_THEME_TAGS = [
  '高顏值', '純愛互動', '演技劇情', '職場都會', '華麗企劃', '角色扮演', '美腿', '高挑長腿', '清新自然', '偶像甜美'
];

const ALL_BACKDROPS = [
  'assets/mood-idol.jpg',
  'assets/mood-cool.jpg',
  'assets/mood-fresh.jpg',
  'assets/mood-mature.jpg',
  'assets/mood-glam.jpg',
  'assets/mood-trendy.jpg'
];

const COVER_BADGES = ['4K 典藏', '話題新作', '完全收錄', '人氣必看', '限定特輯', '高分推薦'];

// 備忘錄指定番號清單（優先置頂收錄，點「看片」直接帶入精準番號搜尋）
const FEATURED_MEMO_CODES = [
  { code: 'HMN-637', actressName: '香水純', studio: 'HONNAKA', title: '備忘錄指定精選・香水純代表話題作' },
  { code: 'IPZZ-850', actressName: '櫻空桃', studio: 'IDEA POCKET', title: '備忘錄指定精選・櫻空桃人氣新作' },
  { code: 'STARS-750', actressName: '宮島芽衣', studio: 'SOD CREATE', title: '備忘錄指定精選・宮島芽衣代表作' },
  { code: 'MIDA-610', actressName: '純白彩永', studio: 'MOODYZ', title: '備忘錄指定精選・純白彩永話題新作' },
  { code: 'MIDV-670', actressName: '石川澪', studio: 'MOODYZ', title: '備忘錄指定精選・石川澪必看代表作' },
  { code: 'CAWD-763', actressName: '伊藤舞雪', studio: 'kawaii*', title: '備忘錄指定精選・伊藤舞雪旗艦作' },
  { code: 'PRED-532', actressName: '楪可憐', studio: 'PREMIUM', title: '備忘錄指定精選・楪可憐熱門代表作' },
  { code: 'FNS-211', actressName: '女神純', studio: 'FALENO', title: '備忘錄指定精選・女神純高質感新作' },
  { code: 'IPZZ-932', actressName: '楓可憐', studio: 'IDEA POCKET', title: '備忘錄指定精選・楓可憐話題代表作' },
  { code: 'MIDA-653', actressName: '小野六花', studio: 'MOODYZ', title: '備忘錄指定精選・小野六花人氣新作' },
  { code: 'STARS-905', actressName: '小倉由菜', studio: 'SOD CREATE', title: '備忘錄指定番號・STARS-905 精選收錄' },
  { code: 'SONS-022', actressName: '河北彩伽', studio: 'S1 NO.1 STYLE', title: '備忘錄指定番號・SONS-022 / SONE-022 精選收錄' },
  { code: 'JUR-580', actressName: '栗山莉緒', studio: 'MADONNA', title: '備忘錄指定番號・JUR-580 精選收錄' },
  { code: 'IPZZ-709', actressName: '佐佐木紗希', studio: 'IDEA POCKET', title: '備忘錄指定番號・IPZZ-709 精選收錄' },
  { code: 'SONE-054', actressName: '淺野心', studio: 'S1 NO.1 STYLE', title: '備忘錄指定番號・SONE-054 精選收錄' },
  { code: 'SONE-318', actressName: '白上咲花', studio: 'S1 NO.1 STYLE', title: '備忘錄指定番號・SONE-318 精選收錄' },
  { code: 'IPX-885', actressName: '相澤南', studio: 'IDEA POCKET', title: '備忘錄指定番號・IPX-885 精選收錄' },
  { code: 'IPX-414', actressName: '桃乃木香奈', studio: 'IDEA POCKET', title: '備忘錄指定番號・IPX-414 精選收錄' },
  { code: 'SSIS-448', actressName: '三上悠亞', studio: 'S1 NO.1 STYLE', title: '備忘錄指定番號・SSIS-448 精選收錄' },
  { code: 'MIDV-373', actressName: '石川澪', studio: 'MOODYZ', title: '備忘錄指定番號・MIDV-373 精選收錄' },
  { code: 'SSIS-055', actressName: '河北彩伽', studio: 'S1 NO.1 STYLE', title: '備忘錄指定番號・SSIS-055 精選收錄' },
  { code: 'DASS-259', actressName: '美谷朱音', studio: 'DAS', title: '備忘錄指定番號・DASS-259 精選收錄' }
];

// 130 位女優 × 總計 1,500+ 部對應作品（含全部備忘錄指定番號）
const VIDEOS = [];
const usedCodes = new Set();
let vidCounter = 1001;
const actressByName = new Map(ACTRESSES.map((a) => [a.name, a]));

// 先加入使用者備忘錄的 22 部指定番號
FEATURED_MEMO_CODES.forEach((item, idx) => {
  const act = actressByName.get(item.actressName) || ACTRESSES[idx % ACTRESSES.length];
  usedCodes.add(item.code);
  VIDEOS.push({
    id: `vid-memo-${idx + 1}`,
    code: item.code,
    title: item.title,
    subtitle: '備忘錄指定收錄',
    actressId: act.id,
    studio: item.studio || act.studio,
    duration: '130 分',
    releaseDate: '2026-12-01',
    rating: 5.0,
    tags: Array.from(new Set(['備忘錄精選', ...act.tags.slice(0, 3)])),
    summary: `使用者備忘錄指定收錄番號（${item.code}），點擊「前往看片」直接帶入番號搜尋。`,
    backdrop: ALL_BACKDROPS[idx % ALL_BACKDROPS.length],
    coverIndex: idx % 5,
    coverBadge: '⭐ 備忘錄指定',
    isMemoPick: true,
    gradient: act.accent,
    links: {
      watch: `https://www.google.com/search?q=${encodeURIComponent(`${item.code} ${act.jaName}`)}`,
      fanza: `https://www.dmm.co.jp/digital/videoa/-/list/search/=/?searchstr=${encodeURIComponent(item.code.replace('-', ''))}`,
      coverSearch: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${item.code} ${act.jaName} 封面`)}`,
      youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${item.code} ${act.name}`)}`
    }
  });
});

ACTRESSES.forEach((act, idx) => {
  const count = idx < 50 ? 12 : 11;
  const spec = act.traits.specialty;
  const parts = TITLE_PARTS[spec] || TITLE_PARTS['純愛互動'];
  const summaries = SUMMARY_TEMPLATES[spec] || SUMMARY_TEMPLATES['純愛互動'];
  const debutYear = Math.max(2005, Math.min(2025, Number(act.debut) || 2020));
  const yearSpan = Math.max(1, 2026 - debutYear + 1);

  for (let k = 0; k < count; k++) {
    let num = 100 + ((idx * 37 + k * 59) % 899);
    let code = `${act.prefix}-${String(num).padStart(3, '0')}`;
    while (usedCodes.has(code)) {
      num = (num % 999) + 1;
      code = `${act.prefix}-${String(num).padStart(3, '0')}`;
    }
    usedCodes.add(code);

    const scene = parts.scenes[(idx + k * 3) % parts.scenes.length];
    const theme = parts.themes[(idx * 2 + k) % parts.themes.length];
    const edition = parts.editions[(idx + k * 5) % parts.editions.length];
    const title = `${scene}・${theme}`;
    const subtitle = edition;

    const year = debutYear + ((idx + k) % yearSpan);
    const month = String(((idx * 3 + k * 5) % 12) + 1).padStart(2, '0');
    const day = String(((idx * 7 + k * 11) % 28) + 1).padStart(2, '0');
    const duration = `${105 + ((idx * 5 + k * 13) % 70)} 分`;
    const rating = Number((4.3 + (((idx * 7 + k * 11) % 8) * 0.1)).toFixed(1));
    const bonusTag = EXTRA_THEME_TAGS[(idx + k * 3) % EXTRA_THEME_TAGS.length];
    const tags = Array.from(new Set([...act.tags.slice(0, 3), bonusTag]));
    const videoBackdrop = k === 0 ? act.backdrop : ALL_BACKDROPS[(idx + k) % ALL_BACKDROPS.length];

    VIDEOS.push({
      id: `vid-${vidCounter++}`,
      code,
      title,
      subtitle,
      actressId: act.id,
      studio: act.studio,
      duration,
      releaseDate: `${year}-${month}-${day}`,
      rating: Math.min(5.0, rating),
      tags,
      summary: summaries[(idx + k) % summaries.length],
      backdrop: videoBackdrop,
      coverIndex: k,
      coverBadge: COVER_BADGES[(idx + k) % COVER_BADGES.length],
      gradient: PALETTES[(idx + k * 2) % PALETTES.length],
      links: {
        watch: `https://www.google.com/search?q=${encodeURIComponent(`${act.jaName} ${act.prefix} 作品 線上看`)}`,
        fanza: `https://www.dmm.co.jp/digital/videoa/-/list/search/=/?searchstr=${encodeURIComponent(act.jaName)}`,
        coverSearch: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${act.jaName} ${act.studio} DVD 封面`)}`,
        youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${act.jaName} ${act.name}`)}`
      }
    });
  }
});

window.DailyPickData = { TRAIT_CATEGORIES, ACTRESSES, ALL_TAGS, VIDEOS };
})();
