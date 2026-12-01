// The 12 phrases as `tasmiyah --list` printed them for v0.6.0 (Arabic
// shortened to a placeholder: no test here depends on it).
import type { PhraseMeta } from '../demo/phrases';

const rows: [string, string, string][] = [
  ['bismillah', 'Bismillāh ir-Raḥmān ir-Raḥīm', 'In the name of Allah, the Most Gracious, the Most Merciful'],
  ['alhamdulillah', 'Alḥamdulillāh', 'All praise is due to Allah'],
  ['subhanallah', 'Subḥān Allāh', 'Glory be to Allah'],
  ['allahuakbar', 'Allāhu Akbar', 'Allah is the Greatest'],
  ['mashallah', 'Mā shāʾ Allāh', 'What Allah has willed'],
  ['inshallah', 'In shāʾ Allāh', 'If Allah wills'],
  ['astaghfirullah', 'Astaghfirullāh', 'I seek forgiveness from Allah'],
  ['tahlil', 'Lā ilāha illā Allāh', 'There is no god but Allah'],
  ['hasbunallah', 'Ḥasbunā Allāhu wa niʿmal wakīl', 'Allah is sufficient for us, and He is the best Disposer of affairs'],
  ['hawqala', 'Lā ḥawla wa lā quwwata illā billāh', 'There is no might nor power except with Allah'],
  ['rabbana', 'Rabbanā ātinā fi d-dunyā ḥasanah', 'Our Lord, give us in this world that which is good'],
  ['salawat', 'Allāhumma ṣalli ʿalā Muḥammad', 'O Allah, send blessings upon Muhammad'],
];

export const P: PhraseMeta[] = rows.map(([slug, translit, english], index) => ({
  index, slug, arabic: 'عربي', translit, english,
}));
