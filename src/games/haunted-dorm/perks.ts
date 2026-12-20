import type {
  ComputedHunterModifiers,
  ComputedPerkModifiers,
  ComputedSurvivorModifiers,
  DormPerkDef,
  HunterPerkDef,
  PerkRarity,
  PerkSide,
  SurvivorPerkDef,
} from './types';

export interface PerkRarityMeta {
  label: string;
  weight: number;
  borderClass: string;
  badgeClass: string;
  textClass: string;
  bgClass: string;
  hex: string;
}

export const PERK_RARITY_META: Record<PerkRarity, PerkRarityMeta> = {
  common: {
    label: 'Обычный',
    weight: 50,
    borderClass: 'border-slate-500/50',
    badgeClass: 'bg-slate-600/35 text-slate-200',
    textClass: 'text-slate-200',
    bgClass: 'bg-slate-800/70',
    hex: '#94A3B8',
  },
  rare: {
    label: 'Редкий',
    weight: 30,
    borderClass: 'border-sky-400/55',
    badgeClass: 'bg-sky-500/25 text-sky-200',
    textClass: 'text-sky-300',
    bgClass: 'bg-sky-950/60',
    hex: '#38BDF8',
  },
  epic: {
    label: 'Эпический',
    weight: 15,
    borderClass: 'border-violet-400/60',
    badgeClass: 'bg-violet-500/25 text-violet-200',
    textClass: 'text-violet-300',
    bgClass: 'bg-violet-950/65',
    hex: '#A855F7',
  },
  legendary: {
    label: 'Легендарный',
    weight: 5,
    borderClass: 'border-amber-400/75',
    badgeClass: 'bg-amber-500/25 text-amber-200',
    textClass: 'text-amber-300',
    bgClass: 'bg-amber-950/55',
    hex: '#FACC15',
  },
};

export const SURVIVOR_PERKS: readonly SurvivorPerkDef[] = [
  // ================= ЭКОНОМИКА (20) =================
  { id: 's_eco_01', side: 'survivor', title: 'Медная копилка', desc: '+8% к доходу золота', rarity: 'common', category: 'economy', icon: 'coins', mods: { goldMult: 0.08 } },
  { id: 's_eco_02', side: 'survivor', title: 'Серебряный счёт', desc: '+12% к доходу золота', rarity: 'common', category: 'economy', icon: 'coins', mods: { goldMult: 0.12 } },
  { id: 's_eco_03', side: 'survivor', title: 'Кабель-менеджмент', desc: '+10% к выработке энергии', rarity: 'common', category: 'economy', icon: 'zap', mods: { energyMult: 0.1 } },
  { id: 's_eco_04', side: 'survivor', title: 'Ночной купон', desc: '-5% к цене улучшений', rarity: 'common', category: 'economy', icon: 'coins', mods: { costDiscount: 0.05 } },
  { id: 's_eco_05', side: 'survivor', title: 'Старый паяльник', desc: '+0.4 энергии/с', rarity: 'common', category: 'economy', icon: 'battery', mods: { flatEnergyPerSec: 0.4 } },
  { id: 's_eco_06', side: 'survivor', title: 'Карманная мелочь', desc: '+4 золота/с', rarity: 'common', category: 'economy', icon: 'coins', mods: { flatGoldPerSec: 4 } },
  { id: 's_eco_07', side: 'survivor', title: 'Смена резцов', desc: '+15% доход шахт', rarity: 'common', category: 'economy', icon: 'hammer', mods: { mineGoldMult: 0.15 } },
  { id: 's_eco_08', side: 'survivor', title: 'Радиатор консоли', desc: '+15% энергия приставок', rarity: 'common', category: 'economy', icon: 'zap', mods: { consoleEnergyMult: 0.15 } },
  { id: 's_eco_09', side: 'survivor', title: 'Кэшбэк строителя', desc: '-8% к цене улучшений', rarity: 'rare', category: 'economy', icon: 'coins', mods: { costDiscount: 0.08 } },
  { id: 's_eco_10', side: 'survivor', title: 'Сберегательный вклад', desc: '+18% к доходу золота', rarity: 'rare', category: 'economy', icon: 'coins', mods: { goldMult: 0.18 } },
  { id: 's_eco_11', side: 'survivor', title: 'Блок питания Gold', desc: '+20% к выработке энергии', rarity: 'rare', category: 'economy', icon: 'battery', mods: { energyMult: 0.2 } },
  { id: 's_eco_12', side: 'survivor', title: 'Глубокое бурение', desc: '+28% доход шахт и +3 зол./с', rarity: 'rare', category: 'economy', icon: 'hammer', mods: { mineGoldMult: 0.28, flatGoldPerSec: 3 } },
  { id: 's_eco_13', side: 'survivor', title: 'Разгон чипа', desc: '+26% энергия приставок', rarity: 'rare', category: 'economy', icon: 'zap', mods: { consoleEnergyMult: 0.26 } },
  { id: 's_eco_14', side: 'survivor', title: 'Выгодный ломбард', desc: '+20% возврат при продаже', rarity: 'rare', category: 'economy', icon: 'coins', mods: { sellRefundBonus: 0.2 } },
  { id: 's_eco_15', side: 'survivor', title: 'Инвест-портфель', desc: '+26% золото и +10% энергия', rarity: 'epic', category: 'economy', icon: 'coins', mods: { goldMult: 0.26, energyMult: 0.1 } },
  { id: 's_eco_16', side: 'survivor', title: 'Оптовый контракт', desc: '-12% к цене и +15% продажа', rarity: 'epic', category: 'economy', icon: 'star', mods: { costDiscount: 0.12, sellRefundBonus: 0.15 } },
  { id: 's_eco_17', side: 'survivor', title: 'Мини-реактор', desc: '+1.5 энергии/с и +18% энергия', rarity: 'epic', category: 'economy', icon: 'battery', mods: { flatEnergyPerSec: 1.5, energyMult: 0.18 } },
  { id: 's_eco_18', side: 'survivor', title: 'Золотая лихорадка', desc: '+15 зол./с и +20% шахты', rarity: 'epic', category: 'economy', icon: 'coins', mods: { flatGoldPerSec: 15, mineGoldMult: 0.2 } },
  { id: 's_eco_19', side: 'survivor', title: 'Нефритовый банк', desc: '+42% золото и -10% цены', rarity: 'legendary', category: 'economy', icon: 'crown', mods: { goldMult: 0.42, costDiscount: 0.1 } },
  { id: 's_eco_20', side: 'survivor', title: 'Ядро процветания', desc: '+35% энергия, +3 эн./с, +25% золото', rarity: 'legendary', category: 'economy', icon: 'crown', mods: { energyMult: 0.35, flatEnergyPerSec: 3, goldMult: 0.25 } },

  // ================= ДВЕРИ И БРОНЯ (20) =================
  { id: 's_door_01', side: 'survivor', title: 'Дополнительные петли', desc: '+12% HP двери', rarity: 'common', category: 'door', icon: 'shield', mods: { doorHpMult: 0.12 } },
  { id: 's_door_02', side: 'survivor', title: 'Стальная накладка', desc: '+6% броня двери', rarity: 'common', category: 'door', icon: 'shield', mods: { doorArmor: 0.06 } },
  { id: 's_door_03', side: 'survivor', title: 'Крепкий засов', desc: '+10% HP двери и +4% броня', rarity: 'common', category: 'door', icon: 'shield', mods: { doorHpMult: 0.1, doorArmor: 0.04 } },
  { id: 's_door_04', side: 'survivor', title: 'Каркас кровати', desc: '+18% HP кровати', rarity: 'common', category: 'door', icon: 'heart', mods: { bedHpMult: 0.18 } },
  { id: 's_door_05', side: 'survivor', title: 'Арматура', desc: '+18% HP всех построек', rarity: 'common', category: 'door', icon: 'hammer', mods: { buildingHpMult: 0.18 } },
  { id: 's_door_06', side: 'survivor', title: 'Мешки с песком', desc: '+25% HP баррикад', rarity: 'common', category: 'door', icon: 'shield', mods: { barricadeHpMult: 0.25 } },
  { id: 's_door_07', side: 'survivor', title: 'Дубовая обшивка', desc: '+16% HP двери', rarity: 'common', category: 'door', icon: 'shield', mods: { doorHpMult: 0.16 } },
  { id: 's_door_08', side: 'survivor', title: 'Укреплённый пол', desc: '+12% HP построек и кровати', rarity: 'common', category: 'door', icon: 'heart', mods: { buildingHpMult: 0.12, bedHpMult: 0.12 } },
  { id: 's_door_09', side: 'survivor', title: 'Листовая броня', desc: '+24% HP двери', rarity: 'rare', category: 'door', icon: 'shield', mods: { doorHpMult: 0.24 } },
  { id: 's_door_10', side: 'survivor', title: 'Композитная плита', desc: '+11% броня двери', rarity: 'rare', category: 'door', icon: 'shield', mods: { doorArmor: 0.11 } },
  { id: 's_door_11', side: 'survivor', title: 'Стальная кровать', desc: '+34% HP кровати', rarity: 'rare', category: 'door', icon: 'heart', mods: { bedHpMult: 0.34 } },
  { id: 's_door_12', side: 'survivor', title: 'Бронебетон', desc: '+45% HP баррикад', rarity: 'rare', category: 'door', icon: 'shield', mods: { barricadeHpMult: 0.45 } },
  { id: 's_door_13', side: 'survivor', title: 'Двойная рама', desc: '+18% HP двери и +20% построек', rarity: 'rare', category: 'door', icon: 'hammer', mods: { doorHpMult: 0.18, buildingHpMult: 0.2 } },
  { id: 's_door_14', side: 'survivor', title: 'Усиленный порог', desc: '+8% броня и +16% HP кровати', rarity: 'rare', category: 'door', icon: 'shield', mods: { doorArmor: 0.08, bedHpMult: 0.16 } },
  { id: 's_door_15', side: 'survivor', title: 'Бункерная створка', desc: '+35% HP двери и +10% броня', rarity: 'epic', category: 'door', icon: 'shield', mods: { doorHpMult: 0.35, doorArmor: 0.1 } },
  { id: 's_door_16', side: 'survivor', title: 'Реактивная броня', desc: '+16% броня и +25% шипы', rarity: 'epic', category: 'door', icon: 'bomb', mods: { doorArmor: 0.16, thornsReflectMult: 0.25 } },
  { id: 's_door_17', side: 'survivor', title: 'Монолитный рубеж', desc: '+65% HP баррикад и +30% построек', rarity: 'epic', category: 'door', icon: 'shield', mods: { barricadeHpMult: 0.65, buildingHpMult: 0.3 } },
  { id: 's_door_18', side: 'survivor', title: 'Сейф-комната', desc: '+50% HP кровати и +25% HP двери', rarity: 'epic', category: 'door', icon: 'heart', mods: { bedHpMult: 0.5, doorHpMult: 0.25 } },
  { id: 's_door_19', side: 'survivor', title: 'Титановая цитадель', desc: '+55% HP двери, +18% броня', rarity: 'legendary', category: 'door', icon: 'crown', mods: { doorHpMult: 0.55, doorArmor: 0.18 } },
  { id: 's_door_20', side: 'survivor', title: 'Неприступная башня', desc: '+80% баррикады, +50% постройки, +50% кровать', rarity: 'legendary', category: 'door', icon: 'crown', mods: { barricadeHpMult: 0.8, buildingHpMult: 0.5, bedHpMult: 0.5 } },

  // ================= ТУРЕЛИ И ТЕСЛА (20) =================
  { id: 's_tur_01', side: 'survivor', title: 'Калибровка стволов', desc: '+10% урон турелей', rarity: 'common', category: 'turret', icon: 'crosshair', mods: { turretDmgMult: 0.1 } },
  { id: 's_tur_02', side: 'survivor', title: 'Лёгкий затвор', desc: '+9% скорострельность турелей', rarity: 'common', category: 'turret', icon: 'activity', mods: { turretRateMult: 0.09 } },
  { id: 's_tur_03', side: 'survivor', title: 'Оптический прицел', desc: '+8% дальность турелей', rarity: 'common', category: 'turret', icon: 'target', mods: { turretRangePct: 0.08 } },
  { id: 's_tur_04', side: 'survivor', title: 'Медная обмотка', desc: '+16% урон Теслы', rarity: 'common', category: 'turret', icon: 'zap', mods: { teslaDmgMult: 0.16 } },
  { id: 's_tur_05', side: 'survivor', title: 'Длинный разряд', desc: '+12% дальность Теслы', rarity: 'common', category: 'turret', icon: 'zap', mods: { teslaRangePct: 0.12 } },
  { id: 's_tur_06', side: 'survivor', title: 'Вольфрам-пули', desc: '+13% урон турелей', rarity: 'common', category: 'turret', icon: 'crosshair', mods: { turretDmgMult: 0.13 } },
  { id: 's_tur_07', side: 'survivor', title: 'Смазка привода', desc: '+12% скорострельность турелей', rarity: 'common', category: 'turret', icon: 'activity', mods: { turretRateMult: 0.12 } },
  { id: 's_tur_08', side: 'survivor', title: 'Удлинённый ствол', desc: '+6% урон и +6% дальность', rarity: 'common', category: 'turret', icon: 'target', mods: { turretDmgMult: 0.06, turretRangePct: 0.06 } },
  { id: 's_tur_09', side: 'survivor', title: 'Бронебойные патроны', desc: '+20% урон турелей', rarity: 'rare', category: 'turret', icon: 'crosshair', mods: { turretDmgMult: 0.2 } },
  { id: 's_tur_10', side: 'survivor', title: 'Штурмовой темп', desc: '+18% скорострельность турелей', rarity: 'rare', category: 'turret', icon: 'activity', mods: { turretRateMult: 0.18 } },
  { id: 's_tur_11', side: 'survivor', title: 'Дальнобойный радар', desc: '+15% дальность всех башен', rarity: 'rare', category: 'turret', icon: 'target', mods: { turretRangePct: 0.15 } },
  { id: 's_tur_12', side: 'survivor', title: 'Высокое напряжение', desc: '+30% урон Теслы и +120мс стан', rarity: 'rare', category: 'turret', icon: 'zap', mods: { teslaDmgMult: 0.3, teslaStunBonusMs: 120 } },
  { id: 's_tur_13', side: 'survivor', title: 'Добивающий залп', desc: '+22% урон при HP цели <35%', rarity: 'rare', category: 'turret', icon: 'swords', mods: { executeLowHpPct: 0.22 } },
  { id: 's_tur_14', side: 'survivor', title: 'Охотник на гигантов', desc: '+18% урон по боссу (ур. 6+)', rarity: 'rare', category: 'turret', icon: 'skull', mods: { antiBossDmgMult: 0.18 } },
  { id: 's_tur_15', side: 'survivor', title: 'Спаренные барабаны', desc: '+22% урон и +16% скорость стрельбы', rarity: 'epic', category: 'turret', icon: 'crosshair', mods: { turretDmgMult: 0.22, turretRateMult: 0.16 } },
  { id: 's_tur_16', side: 'survivor', title: 'Штормовая катушка', desc: '+45% урон Теслы, +22% дальность', rarity: 'epic', category: 'turret', icon: 'zap', mods: { teslaDmgMult: 0.45, teslaRangePct: 0.22 } },
  { id: 's_tur_17', side: 'survivor', title: 'Снайперская оптика', desc: '+24% дальность и +18% урон', rarity: 'epic', category: 'turret', icon: 'target', mods: { turretRangePct: 0.24, turretDmgMult: 0.18 } },
  { id: 's_tur_18', side: 'survivor', title: 'Анти-босс калибр', desc: '+35% урон по Охотнику ур. 6+', rarity: 'epic', category: 'turret', icon: 'swords', mods: { antiBossDmgMult: 0.35 } },
  { id: 's_tur_19', side: 'survivor', title: 'Омега-артиллерия', desc: '+40% урон, +24% темп, +16% дальность', rarity: 'legendary', category: 'turret', icon: 'crown', mods: { turretDmgMult: 0.4, turretRateMult: 0.24, turretRangePct: 0.16 } },
  { id: 's_tur_20', side: 'survivor', title: 'Сердце Зевса', desc: '+70% урон Теслы, +300мс стан, +25% дальность', rarity: 'legendary', category: 'turret', icon: 'zap', mods: { teslaDmgMult: 0.7, teslaStunBonusMs: 300, teslaRangePct: 0.25 } },

  // ================= КРИТ И СТИХИИ (20) =================
  { id: 's_ele_01', side: 'survivor', title: 'Удача стрелка', desc: '+7% шанс крита турелей', rarity: 'common', category: 'crit_elem', icon: 'target', mods: { critChance: 0.07 } },
  { id: 's_ele_02', side: 'survivor', title: 'Острый наконечник', desc: '+25% бонус крит-урона', rarity: 'common', category: 'crit_elem', icon: 'swords', mods: { critDmgBonus: 0.25 } },
  { id: 's_ele_03', side: 'survivor', title: 'Иней на стволе', desc: '+8% шанс замедлить Охотника', rarity: 'common', category: 'crit_elem', icon: 'snowflake', mods: { frostChance: 0.08 } },
  { id: 's_ele_04', side: 'survivor', title: 'Зажигательные пули', desc: '+0.6% HP/с поджог от попаданий', rarity: 'common', category: 'crit_elem', icon: 'flame', mods: { burnDpsPct: 0.006 } },
  { id: 's_ele_05', side: 'survivor', title: 'Статический заряд', desc: '+8% шанс доп. разряда молнии', rarity: 'common', category: 'crit_elem', icon: 'zap', mods: { chainLightningChance: 0.08 } },
  { id: 's_ele_06', side: 'survivor', title: 'Точный глаз', desc: '+9% шанс крита', rarity: 'common', category: 'crit_elem', icon: 'eye', mods: { critChance: 0.09 } },
  { id: 's_ele_07', side: 'survivor', title: 'Угольки', desc: '+0.8% HP/с поджог', rarity: 'common', category: 'crit_elem', icon: 'flame', mods: { burnDpsPct: 0.008 } },
  { id: 's_ele_08', side: 'survivor', title: 'Крио-напыление', desc: '+11% шанс замедления', rarity: 'common', category: 'crit_elem', icon: 'snowflake', mods: { frostChance: 0.11 } },
  { id: 's_ele_09', side: 'survivor', title: 'Меткий удар', desc: '+12% крит-шанс и +20% крит-урон', rarity: 'rare', category: 'crit_elem', icon: 'target', mods: { critChance: 0.12, critDmgBonus: 0.2 } },
  { id: 's_ele_10', side: 'survivor', title: 'Ледяной шквал', desc: '+18% шанс заморозки', rarity: 'rare', category: 'crit_elem', icon: 'snowflake', mods: { frostChance: 0.18 } },
  { id: 's_ele_11', side: 'survivor', title: 'Напалм', desc: '+1.4% HP/с поджог', rarity: 'rare', category: 'crit_elem', icon: 'flame', mods: { burnDpsPct: 0.014 } },
  { id: 's_ele_12', side: 'survivor', title: 'Цепная дуга', desc: '+16% шанс молнии по Охотнику', rarity: 'rare', category: 'crit_elem', icon: 'zap', mods: { chainLightningChance: 0.16 } },
  { id: 's_ele_13', side: 'survivor', title: 'Тяжёлый крит', desc: '+55% бонус крит-урона', rarity: 'rare', category: 'crit_elem', icon: 'bomb', mods: { critDmgBonus: 0.55 } },
  { id: 's_ele_14', side: 'survivor', title: 'Пламенный лёд', desc: '+10% заморозка и +1% поджог', rarity: 'rare', category: 'crit_elem', icon: 'sparkles', mods: { frostChance: 0.1, burnDpsPct: 0.01 } },
  { id: 's_ele_15', side: 'survivor', title: 'Фокусировка света', desc: '+18% крит-шанс и +40% крит-урон', rarity: 'epic', category: 'crit_elem', icon: 'eye', mods: { critChance: 0.18, critDmgBonus: 0.4 } },
  { id: 's_ele_16', side: 'survivor', title: 'Грозовая дуга', desc: '+24% цепная молния и +15% Тесла', rarity: 'epic', category: 'crit_elem', icon: 'zap', mods: { chainLightningChance: 0.24, teslaDmgMult: 0.15 } },
  { id: 's_ele_17', side: 'survivor', title: 'Адское пламя', desc: '+2.4% HP/с поджог и +12% урон', rarity: 'epic', category: 'crit_elem', icon: 'flame', mods: { burnDpsPct: 0.024, turretDmgMult: 0.12 } },
  { id: 's_ele_18', side: 'survivor', title: 'Вечная мерзлота', desc: '+28% заморозка и +15% крит-шанс', rarity: 'epic', category: 'crit_elem', icon: 'snowflake', mods: { frostChance: 0.28, critChance: 0.15 } },
  { id: 's_ele_19', side: 'survivor', title: 'Гнев стихий', desc: '+22% крит, +18% заморозка, +2.2% поджог', rarity: 'legendary', category: 'crit_elem', icon: 'crown', mods: { critChance: 0.22, frostChance: 0.18, burnDpsPct: 0.022 } },
  { id: 's_ele_20', side: 'survivor', title: 'Абсолютный разряд', desc: '+35% цепная молния и +90% крит-урон', rarity: 'legendary', category: 'crit_elem', icon: 'zap', mods: { chainLightningChance: 0.35, critDmgBonus: 0.9 } },

  // ================= СПЕЦТЕХНИКА И УДАЧА (20) =================
  { id: 's_spc_01', side: 'survivor', title: 'Счастливый листок', desc: '+20% награда Клевера', rarity: 'common', category: 'special', icon: 'clover', mods: { cloverValueMult: 0.2 } },
  { id: 's_spc_02', side: 'survivor', title: 'Быстрый клевер', desc: '+18% частота Клевера', rarity: 'common', category: 'special', icon: 'clover', mods: { cloverSpeedMult: 0.18 } },
  { id: 's_spc_03', side: 'survivor', title: 'Прошивка банкомата', desc: '+22% бонус Банкомата', rarity: 'common', category: 'special', icon: 'coins', mods: { atmGoldMult: 0.22 } },
  { id: 's_spc_04', side: 'survivor', title: 'Заострённые шипы', desc: '+20% отражение Разрядника', rarity: 'common', category: 'special', icon: 'zap', mods: { thornsReflectMult: 0.2 } },
  { id: 's_spc_05', side: 'survivor', title: 'Усиленный капкан', desc: '+450мс стан Капкана', rarity: 'common', category: 'special', icon: 'skull', mods: { trapDurBonusMs: 450 } },
  { id: 's_spc_06', side: 'survivor', title: 'Плотное поле', desc: '+700мс длительность Энергощита', rarity: 'common', category: 'special', icon: 'shield', mods: { shieldDurBonusMs: 700 } },
  { id: 's_spc_07', side: 'survivor', title: 'Яркий оберег', desc: '+600мс оглушение Оберега', rarity: 'common', category: 'special', icon: 'sparkles', mods: { charmStunBonusMs: 600 } },
  { id: 's_spc_08', side: 'survivor', title: 'Тёплый фриз', desc: '+10% шанс крио и +10% шипы', rarity: 'common', category: 'special', icon: 'snowflake', mods: { frostChance: 0.1, thornsReflectMult: 0.1 } },
  { id: 's_spc_09', side: 'survivor', title: 'Золотой терминал', desc: '+40% бонус Банкомата', rarity: 'rare', category: 'special', icon: 'coins', mods: { atmGoldMult: 0.4 } },
  { id: 's_spc_10', side: 'survivor', title: 'Сад удачи', desc: '+35% награда и +25% частота Клевера', rarity: 'rare', category: 'special', icon: 'clover', mods: { cloverValueMult: 0.35, cloverSpeedMult: 0.25 } },
  { id: 's_spc_11', side: 'survivor', title: 'Ток высокого класса', desc: '+40% отражение Разрядника', rarity: 'rare', category: 'special', icon: 'zap', mods: { thornsReflectMult: 0.4 } },
  { id: 's_spc_12', side: 'survivor', title: 'Титан-капкан', desc: '+950мс стан Капкана', rarity: 'rare', category: 'special', icon: 'skull', mods: { trapDurBonusMs: 950 } },
  { id: 's_spc_13', side: 'survivor', title: 'Стабилизатор щита', desc: '+1.4с Энергощита', rarity: 'rare', category: 'special', icon: 'shield', mods: { shieldDurBonusMs: 1400 } },
  { id: 's_spc_14', side: 'survivor', title: 'Освящённая печать', desc: '+1.2с оглушение Оберега', rarity: 'rare', category: 'special', icon: 'sparkles', mods: { charmStunBonusMs: 1200 } },
  { id: 's_spc_15', side: 'survivor', title: 'Чёрный рынок Pro', desc: '+55% Банкомат и +15% золото', rarity: 'epic', category: 'special', icon: 'coins', mods: { atmGoldMult: 0.55, goldMult: 0.15 } },
  { id: 's_spc_16', side: 'survivor', title: 'Благословение удачи', desc: '+55% награда и +40% скорость Клевера', rarity: 'epic', category: 'special', icon: 'clover', mods: { cloverValueMult: 0.55, cloverSpeedMult: 0.4 } },
  { id: 's_spc_17', side: 'survivor', title: 'Высоковольтный забор', desc: '+75% отражение Разрядника', rarity: 'epic', category: 'special', icon: 'zap', mods: { thornsReflectMult: 0.75 } },
  { id: 's_spc_18', side: 'survivor', title: 'Вечный купол', desc: '+2.2с щит и +1.5с Оберег', rarity: 'epic', category: 'special', icon: 'shield', mods: { shieldDurBonusMs: 2200, charmStunBonusMs: 1500 } },
  { id: 's_spc_19', side: 'survivor', title: 'Талисман миллионера', desc: '+90% Банкомат, +80% Клевер', rarity: 'legendary', category: 'special', icon: 'crown', mods: { atmGoldMult: 0.9, cloverValueMult: 0.8 } },
  { id: 's_spc_20', side: 'survivor', title: 'Контур контроля', desc: '+1.8с Капкан, +2.5с Щит, +2с Оберег', rarity: 'legendary', category: 'special', icon: 'star', mods: { trapDurBonusMs: 1800, shieldDurBonusMs: 2500, charmStunBonusMs: 2000 } },

  // ================= РЕМОНТ И НАВЫКИ (20) =================
  { id: 's_rep_01', side: 'survivor', title: 'Набор ключей', desc: '+15% скорость ремонта', rarity: 'common', category: 'repair', icon: 'wrench', mods: { repairMult: 0.15 } },
  { id: 's_rep_02', side: 'survivor', title: 'Живой металл', desc: '+0.6% HP/с реген двери', rarity: 'common', category: 'repair', icon: 'heart', mods: { doorRegenPct: 0.6 } },
  { id: 's_rep_03', side: 'survivor', title: 'Мягкая регенерация', desc: '+0.8% HP/с реген кровати', rarity: 'common', category: 'repair', icon: 'heart', mods: { bedRegenPct: 0.8 } },
  { id: 's_rep_04', side: 'survivor', title: 'Конденсатор залпа', desc: '-10% откат Перегрузки', rarity: 'common', category: 'repair', icon: 'clock', mods: { overchargeCdMult: -0.1 } },
  { id: 's_rep_05', side: 'survivor', title: 'Долгий форсаж', desc: '+1с длительность Перегрузки', rarity: 'common', category: 'repair', icon: 'zap', mods: { overchargeDurBonusMs: 1000 } },
  { id: 's_rep_06', side: 'survivor', title: 'Быстрый фотон', desc: '-10% откат Вспышки', rarity: 'common', category: 'repair', icon: 'clock', mods: { flashCdMult: -0.1 } },
  { id: 's_rep_07', side: 'survivor', title: 'Яркая дуга', desc: '+450мс стан Вспышки', rarity: 'common', category: 'repair', icon: 'sparkles', mods: { flashStunBonusMs: 450 } },
  { id: 's_rep_08', side: 'survivor', title: 'Авто-сварка', desc: '+20% ремонт', rarity: 'common', category: 'repair', icon: 'wrench', mods: { repairMult: 0.2 } },
  { id: 's_rep_09', side: 'survivor', title: 'Нано-клей', desc: '+1.2% HP/с реген двери', rarity: 'rare', category: 'repair', icon: 'wrench', mods: { doorRegenPct: 1.2 } },
  { id: 's_rep_10', side: 'survivor', title: 'Бригада механиков', desc: '+35% эффективность ремонта', rarity: 'rare', category: 'repair', icon: 'wrench', mods: { repairMult: 0.35 } },
  { id: 's_rep_11', side: 'survivor', title: 'Охладитель цепи', desc: '-18% откат Перегрузки', rarity: 'rare', category: 'repair', icon: 'clock', mods: { overchargeCdMult: -0.18 } },
  { id: 's_rep_12', side: 'survivor', title: 'Ультра-перегрузка', desc: '+2с длительность Перегрузки', rarity: 'rare', category: 'repair', icon: 'zap', mods: { overchargeDurBonusMs: 2000 } },
  { id: 's_rep_13', side: 'survivor', title: 'Стробоскоп', desc: '-18% откат и +600мс Вспышка', rarity: 'rare', category: 'repair', icon: 'sparkles', mods: { flashCdMult: -0.18, flashStunBonusMs: 600 } },
  { id: 's_rep_14', side: 'survivor', title: 'Сон здоровья', desc: '+1.6% HP/с реген кровати', rarity: 'rare', category: 'repair', icon: 'heart', mods: { bedRegenPct: 1.6 } },
  { id: 's_rep_15', side: 'survivor', title: 'Био-броня', desc: '+2% HP/с дверь и +2% кровать', rarity: 'epic', category: 'repair', icon: 'heart', mods: { doorRegenPct: 2, bedRegenPct: 2 } },
  { id: 's_rep_16', side: 'survivor', title: 'Шеф-инженер', desc: '+60% ремонт и +1% реген двери', rarity: 'epic', category: 'repair', icon: 'wrench', mods: { repairMult: 0.6, doorRegenPct: 1 } },
  { id: 's_rep_17', side: 'survivor', title: 'Квантовый форсаж', desc: '-24% откат и +2.8с Перегрузки', rarity: 'epic', category: 'repair', icon: 'zap', mods: { overchargeCdMult: -0.24, overchargeDurBonusMs: 2800 } },
  { id: 's_rep_18', side: 'survivor', title: 'Ослепляющая волна', desc: '-24% откат и +1.2с Вспышки', rarity: 'epic', category: 'repair', icon: 'sparkles', mods: { flashCdMult: -0.24, flashStunBonusMs: 1200 } },
  { id: 's_rep_19', side: 'survivor', title: 'Бессмертная дверь', desc: '+3.2% HP/с дверь и +90% ремонт', rarity: 'legendary', category: 'repair', icon: 'crown', mods: { doorRegenPct: 3.2, repairMult: 0.9 } },
  { id: 's_rep_20', side: 'survivor', title: 'Повелитель времени', desc: '-30% откат Перегрузки и Вспышки', rarity: 'legendary', category: 'repair', icon: 'clock', mods: { overchargeCdMult: -0.3, flashCdMult: -0.3, overchargeDurBonusMs: 2000 } },
];

export const HUNTER_PERKS: readonly HunterPerkDef[] = [
  // ================= УРОН И ПРОБИТИЕ (20) =================
  { id: 'h_dmg_01', side: 'hunter', title: 'Острые когти', desc: '+10% урон', rarity: 'common', category: 'damage', icon: 'swords', mods: { dmgMult: 0.1 } },
  { id: 'h_dmg_02', side: 'hunter', title: 'Каменные кулаки', desc: '+6 плоского урона', rarity: 'common', category: 'damage', icon: 'hammer', mods: { flatDmg: 6 } },
  { id: 'h_dmg_03', side: 'hunter', title: 'Щели в броне', desc: '+8% пробитие брони', rarity: 'common', category: 'damage', icon: 'target', mods: { armorPenPct: 0.08 } },
  { id: 'h_dmg_04', side: 'hunter', title: 'Тёмная сила', desc: '+13% урон', rarity: 'common', category: 'damage', icon: 'swords', mods: { dmgMult: 0.13 } },
  { id: 'h_dmg_05', side: 'hunter', title: 'Ярость раненого', desc: '+18% урон при низком HP', rarity: 'common', category: 'damage', icon: 'flame', mods: { lowHpDmgBonus: 0.18 } },
  { id: 'h_dmg_06', side: 'hunter', title: 'Зубы кошмара', desc: '+10 плоского урона', rarity: 'common', category: 'damage', icon: 'skull', mods: { flatDmg: 10 } },
  { id: 'h_dmg_07', side: 'hunter', title: 'Разрыв стали', desc: '+11% пробитие брони', rarity: 'common', category: 'damage', icon: 'target', mods: { armorPenPct: 0.11 } },
  { id: 'h_dmg_08', side: 'hunter', title: 'Тяжёлый удар', desc: '+8% урон и +8% двери', rarity: 'common', category: 'damage', icon: 'hammer', mods: { dmgMult: 0.08, doorDmgMult: 0.08 } },
  { id: 'h_dmg_09', side: 'hunter', title: 'Багровая мощь', desc: '+20% урон', rarity: 'rare', category: 'damage', icon: 'swords', mods: { dmgMult: 0.2 } },
  { id: 'h_dmg_10', side: 'hunter', title: 'Заострённые рога', desc: '+16% пробитие брони', rarity: 'rare', category: 'damage', icon: 'target', mods: { armorPenPct: 0.16 } },
  { id: 'h_dmg_11', side: 'hunter', title: 'Огонь крови', desc: '+30% бонус при низком HP', rarity: 'rare', category: 'damage', icon: 'flame', mods: { lowHpDmgBonus: 0.3 } },
  { id: 'h_dmg_12', side: 'hunter', title: 'Титан-удар', desc: '+25 плоского урона', rarity: 'rare', category: 'damage', icon: 'hammer', mods: { flatDmg: 25 } },
  { id: 'h_dmg_13', side: 'hunter', title: 'Пролом брони', desc: '+14% урон и +12% пробитие', rarity: 'rare', category: 'damage', icon: 'swords', mods: { dmgMult: 0.14, armorPenPct: 0.12 } },
  { id: 'h_dmg_14', side: 'hunter', title: 'Гнев ночи', desc: '+18% урон и +15% урон в Ярости', rarity: 'rare', category: 'damage', icon: 'moon', mods: { dmgMult: 0.18, rageDmgBonus: 0.15 } },
  { id: 'h_dmg_15', side: 'hunter', title: 'Печать палача', desc: '+30% урон и +16% пробитие', rarity: 'epic', category: 'damage', icon: 'skull', mods: { dmgMult: 0.3, armorPenPct: 0.16 } },
  { id: 'h_dmg_16', side: 'hunter', title: 'Берсерк-режим', desc: '+50% урон при низком HP', rarity: 'epic', category: 'damage', icon: 'flame', mods: { lowHpDmgBonus: 0.5 } },
  { id: 'h_dmg_17', side: 'hunter', title: 'Обсидиановый удар', desc: '+60 плоского урона и +12% урон', rarity: 'epic', category: 'damage', icon: 'hammer', mods: { flatDmg: 60, dmgMult: 0.12 } },
  { id: 'h_dmg_18', side: 'hunter', title: 'Кровавый меч', desc: '+26% урон и +20% по кроватям', rarity: 'epic', category: 'damage', icon: 'swords', mods: { dmgMult: 0.26, bedDmgMult: 0.2 } },
  { id: 'h_dmg_19', side: 'hunter', title: 'Владыка разрушения', desc: '+45% урон и +25% пробитие', rarity: 'legendary', category: 'damage', icon: 'crown', mods: { dmgMult: 0.45, armorPenPct: 0.25 } },
  { id: 'h_dmg_20', side: 'hunter', title: 'Апокалипсис', desc: '+35% урон, +65% при низком HP, +80 плоского', rarity: 'legendary', category: 'damage', icon: 'bomb', mods: { dmgMult: 0.35, lowHpDmgBonus: 0.65, flatDmg: 80 } },

  // ================= ВЫЖИВАЕМОСТЬ И ВАМПИРИЗМ (20) =================
  { id: 'h_sus_01', side: 'hunter', title: 'Крепкая шкура', desc: '+12% макс. HP', rarity: 'common', category: 'sustain', icon: 'shield', mods: { maxHpMult: 0.12 } },
  { id: 'h_sus_02', side: 'hunter', title: 'Хитин', desc: '+6% броня от атак', rarity: 'common', category: 'sustain', icon: 'shield', mods: { armorPct: 0.06 } },
  { id: 'h_sus_03', side: 'hunter', title: 'Жажда крови', desc: '+6% вампиризм', rarity: 'common', category: 'sustain', icon: 'heart', mods: { lifestealPct: 0.06 } },
  { id: 'h_sus_04', side: 'hunter', title: 'Дыхание алтаря', desc: '+22% скорость хила на алтаре', rarity: 'common', category: 'sustain', icon: 'heart', mods: { altarHealMult: 0.22 } },
  { id: 'h_sus_05', side: 'hunter', title: 'Плотная аура', desc: '+120 плоского HP', rarity: 'common', category: 'sustain', icon: 'ghost', mods: { flatHp: 120 } },
  { id: 'h_sus_06', side: 'hunter', title: 'Тёмная регенерация', desc: '+0.8% макс. HP/с', rarity: 'common', category: 'sustain', icon: 'activity', mods: { hpRegenPct: 0.8 } },
  { id: 'h_sus_07', side: 'hunter', title: 'Сбор эссенции', desc: '+5% хил за слом постройки', rarity: 'common', category: 'sustain', icon: 'skull', mods: { breakHealPct: 0.05 } },
  { id: 'h_sus_08', side: 'hunter', title: 'Лакомство ночи', desc: '+8% хил за убийство игрока', rarity: 'common', category: 'sustain', icon: 'heart', mods: { killHealPct: 0.08 } },
  { id: 'h_sus_09', side: 'hunter', title: 'Панцирь зверя', desc: '+22% макс. HP', rarity: 'rare', category: 'sustain', icon: 'shield', mods: { maxHpMult: 0.22 } },
  { id: 'h_sus_10', side: 'hunter', title: 'Тёмная чешуя', desc: '+11% броня', rarity: 'rare', category: 'sustain', icon: 'shield', mods: { armorPct: 0.11 } },
  { id: 'h_sus_11', side: 'hunter', title: 'Клыки вампира', desc: '+12% вампиризм', rarity: 'rare', category: 'sustain', icon: 'heart', mods: { lifestealPct: 0.12 } },
  { id: 'h_sus_12', side: 'hunter', title: 'Зов алтаря', desc: '+45% хил на алтаре и +1% реген', rarity: 'rare', category: 'sustain', icon: 'moon', mods: { altarHealMult: 0.45, hpRegenPct: 1 } },
  { id: 'h_sus_13', side: 'hunter', title: 'Кровавый пир', desc: '+15% хил за убийство', rarity: 'rare', category: 'sustain', icon: 'skull', mods: { killHealPct: 0.15 } },
  { id: 'h_sus_14', side: 'hunter', title: 'Пожиратель обломков', desc: '+10% хил за слом постройки', rarity: 'rare', category: 'sustain', icon: 'hammer', mods: { breakHealPct: 0.1 } },
  { id: 'h_sus_15', side: 'hunter', title: 'Багровый бессмертный', desc: '+34% макс. HP и +12% броня', rarity: 'epic', category: 'sustain', icon: 'shield', mods: { maxHpMult: 0.34, armorPct: 0.12 } },
  { id: 'h_sus_16', side: 'hunter', title: 'Сытый демон', desc: '+20% вампиризм и +2% реген', rarity: 'epic', category: 'sustain', icon: 'heart', mods: { lifestealPct: 0.2, hpRegenPct: 2 } },
  { id: 'h_sus_17', side: 'hunter', title: 'Древнее тело', desc: '+600 HP и +18% макс. HP', rarity: 'epic', category: 'sustain', icon: 'ghost', mods: { flatHp: 600, maxHpMult: 0.18 } },
  { id: 'h_sus_18', side: 'hunter', title: 'Жатва жизни', desc: '+25% за убийство и +14% за слом', rarity: 'epic', category: 'sustain', icon: 'skull', mods: { killHealPct: 0.25, breakHealPct: 0.14 } },
  { id: 'h_sus_19', side: 'hunter', title: 'Тёмный колосс', desc: '+55% макс. HP и +18% броня', rarity: 'legendary', category: 'sustain', icon: 'crown', mods: { maxHpMult: 0.55, armorPct: 0.18 } },
  { id: 'h_sus_20', side: 'hunter', title: 'Вечный вампиризм', desc: '+28% вампиризм, +3% реген, +80% алтарь', rarity: 'legendary', category: 'sustain', icon: 'heart', mods: { lifestealPct: 0.28, hpRegenPct: 3, altarHealMult: 0.8 } },

  // ================= МОБИЛЬНОСТЬ (20) =================
  { id: 'h_mob_01', side: 'hunter', title: 'Лёгкий шаг', desc: '+6% скорость бега', rarity: 'common', category: 'mobility', icon: 'wind', mods: { moveSpeedMult: 0.06 } },
  { id: 'h_mob_02', side: 'hunter', title: 'Быстрые лапы', desc: '+7% скорость атаки', rarity: 'common', category: 'mobility', icon: 'activity', mods: { attackSpeedMult: 0.07 } },
  { id: 'h_mob_03', side: 'hunter', title: 'Тёплая кровь', desc: '+15% сопротивление замедлению', rarity: 'common', category: 'mobility', icon: 'snowflake', mods: { slowResistPct: 0.15 } },
  { id: 'h_mob_04', side: 'hunter', title: 'Твёрдая воля', desc: '+12% сопротивление оглушению', rarity: 'common', category: 'mobility', icon: 'shield', mods: { stunResistPct: 0.12 } },
  { id: 'h_mob_05', side: 'hunter', title: 'Запах страха', desc: '+12% скорость охоты на бегунов', rarity: 'common', category: 'mobility', icon: 'eye', mods: { runnerHuntSpeedBonus: 0.12 } },
  { id: 'h_mob_06', side: 'hunter', title: 'Спринт тени', desc: '+9% скорость бега', rarity: 'common', category: 'mobility', icon: 'wind', mods: { moveSpeedMult: 0.09 } },
  { id: 'h_mob_07', side: 'hunter', title: 'Шквал ударов', desc: '+10% скорость атаки', rarity: 'common', category: 'mobility', icon: 'swords', mods: { attackSpeedMult: 0.1 } },
  { id: 'h_mob_08', side: 'hunter', title: 'Долгий рывок', desc: '+800мс длительность Рывка', rarity: 'common', category: 'mobility', icon: 'wind', mods: { dashDurBonusMs: 800 } },
  { id: 'h_mob_09', side: 'hunter', title: 'Летучий ужас', desc: '+14% скорость бега', rarity: 'rare', category: 'mobility', icon: 'wind', mods: { moveSpeedMult: 0.14 } },
  { id: 'h_mob_10', side: 'hunter', title: 'Свирепый темп', desc: '+16% скорость атаки', rarity: 'rare', category: 'mobility', icon: 'activity', mods: { attackSpeedMult: 0.16 } },
  { id: 'h_mob_11', side: 'hunter', title: 'Невосприимчивость', desc: '+28% защита от замедления', rarity: 'rare', category: 'mobility', icon: 'snowflake', mods: { slowResistPct: 0.28 } },
  { id: 'h_mob_12', side: 'hunter', title: 'Железный разум', desc: '+25% защита от оглушения', rarity: 'rare', category: 'mobility', icon: 'shield', mods: { stunResistPct: 0.25 } },
  { id: 'h_mob_13', side: 'hunter', title: 'Прыжок пантеры', desc: '+1.5с длительность Рывка', rarity: 'rare', category: 'mobility', icon: 'wind', mods: { dashDurBonusMs: 1500 } },
  { id: 'h_mob_14', side: 'hunter', title: 'Хищный инстинкт', desc: '+25% скорость к бегунам', rarity: 'rare', category: 'mobility', icon: 'eye', mods: { runnerHuntSpeedBonus: 0.25 } },
  { id: 'h_mob_15', side: 'hunter', title: 'Вихрь кошмара', desc: '+20% бег и +16% атака', rarity: 'epic', category: 'mobility', icon: 'wind', mods: { moveSpeedMult: 0.2, attackSpeedMult: 0.16 } },
  { id: 'h_mob_16', side: 'hunter', title: 'Сквозь лёд', desc: '+45% анти-замедление и +25% анти-стан', rarity: 'epic', category: 'mobility', icon: 'snowflake', mods: { slowResistPct: 0.45, stunResistPct: 0.25 } },
  { id: 'h_mob_17', side: 'hunter', title: 'Безумное лезвие', desc: '+26% скорость атаки', rarity: 'epic', category: 'mobility', icon: 'swords', mods: { attackSpeedMult: 0.26 } },
  { id: 'h_mob_18', side: 'hunter', title: 'Призрачный ветер', desc: '+2.5с Рывка и +14% бег', rarity: 'epic', category: 'mobility', icon: 'ghost', mods: { dashDurBonusMs: 2500, moveSpeedMult: 0.14 } },
  { id: 'h_mob_19', side: 'hunter', title: 'Неуловимая тень', desc: '+30% бег, +50% анти-замедление', rarity: 'legendary', category: 'mobility', icon: 'crown', mods: { moveSpeedMult: 0.3, slowResistPct: 0.5 } },
  { id: 'h_mob_20', side: 'hunter', title: 'Ураган ударов', desc: '+38% атака и +45% анти-стан', rarity: 'legendary', category: 'mobility', icon: 'star', mods: { attackSpeedMult: 0.38, stunResistPct: 0.45 } },

  // ================= НАВЫКИ И ОТКАТЫ (20) =================
  { id: 'h_skl_01', side: 'hunter', title: 'Ритм тьмы', desc: '-8% откат всех навыков', rarity: 'common', category: 'skills', icon: 'clock', mods: { skillCdMult: -0.08 } },
  { id: 'h_skl_02', side: 'hunter', title: 'Долгий гнев', desc: '+1с длительность Ярости', rarity: 'common', category: 'skills', icon: 'flame', mods: { rageDurBonusMs: 1000 } },
  { id: 'h_skl_03', side: 'hunter', title: 'Широкая волна', desc: '+12% радиус спецнавыка', rarity: 'common', category: 'skills', icon: 'sparkles', mods: { specialRadiusMult: 0.12 } },
  { id: 'h_skl_04', side: 'hunter', title: 'Сильная магия', desc: '+14% мощь спецнавыка', rarity: 'common', category: 'skills', icon: 'sparkles', mods: { specialPowerMult: 0.14 } },
  { id: 'h_skl_05', side: 'hunter', title: 'Жнец душ', desc: '+14% к сбору душ', rarity: 'common', category: 'skills', icon: 'ghost', mods: { soulsMult: 0.14 } },
  { id: 'h_skl_06', side: 'hunter', title: 'Жажда опыта', desc: '+14% к опыту (XP)', rarity: 'common', category: 'skills', icon: 'star', mods: { xpMult: 0.14 } },
  { id: 'h_skl_07', side: 'hunter', title: 'Пассивная тьма', desc: '+1.5 душ/с', rarity: 'common', category: 'skills', icon: 'ghost', mods: { flatSoulsPerSec: 1.5 } },
  { id: 'h_skl_08', side: 'hunter', title: 'Огненная ярость', desc: '+12% урон в Ярости', rarity: 'common', category: 'skills', icon: 'flame', mods: { rageDmgBonus: 0.12 } },
  { id: 'h_skl_09', side: 'hunter', title: 'Хронос ночи', desc: '-15% откат всех навыков', rarity: 'rare', category: 'skills', icon: 'clock', mods: { skillCdMult: -0.15 } },
  { id: 'h_skl_10', side: 'hunter', title: 'Неистовая ярость', desc: '+2с Ярости и +18% урон', rarity: 'rare', category: 'skills', icon: 'flame', mods: { rageDurBonusMs: 2000, rageDmgBonus: 0.18 } },
  { id: 'h_skl_11', side: 'hunter', title: 'Гигантская волна', desc: '+25% радиус спецнавыка', rarity: 'rare', category: 'skills', icon: 'sparkles', mods: { specialRadiusMult: 0.25 } },
  { id: 'h_skl_12', side: 'hunter', title: 'Усиленный ритуал', desc: '+26% мощь спецнавыка', rarity: 'rare', category: 'skills', icon: 'sparkles', mods: { specialPowerMult: 0.26 } },
  { id: 'h_skl_13', side: 'hunter', title: 'Пылесос душ', desc: '+28% душ и +2 душ/с', rarity: 'rare', category: 'skills', icon: 'ghost', mods: { soulsMult: 0.28, flatSoulsPerSec: 2 } },
  { id: 'h_skl_14', side: 'hunter', title: 'Быстрая эволюция', desc: '+28% опыта (XP)', rarity: 'rare', category: 'skills', icon: 'star', mods: { xpMult: 0.28 } },
  { id: 'h_skl_15', side: 'hunter', title: 'Бесконечный гнев', desc: '-22% откат и +2.5с Ярости', rarity: 'epic', category: 'skills', icon: 'flame', mods: { skillCdMult: -0.22, rageDurBonusMs: 2500 } },
  { id: 'h_skl_16', side: 'hunter', title: 'Глобальный импульс', desc: '+40% радиус и +32% мощь навыка', rarity: 'epic', category: 'skills', icon: 'sparkles', mods: { specialRadiusMult: 0.4, specialPowerMult: 0.32 } },
  { id: 'h_skl_17', side: 'hunter', title: 'Повелитель душ', desc: '+45% душ и +4 душ/с', rarity: 'epic', category: 'skills', icon: 'ghost', mods: { soulsMult: 0.45, flatSoulsPerSec: 4 } },
  { id: 'h_skl_18', side: 'hunter', title: 'Мудрость древних', desc: '+45% опыта (XP)', rarity: 'epic', category: 'skills', icon: 'star', mods: { xpMult: 0.45 } },
  { id: 'h_skl_19', side: 'hunter', title: 'Владыка бездны', desc: '-30% откат, +45% мощь и +40% радиус', rarity: 'legendary', category: 'skills', icon: 'crown', mods: { skillCdMult: -0.3, specialPowerMult: 0.45, specialRadiusMult: 0.4 } },
  { id: 'h_skl_20', side: 'hunter', title: 'Вознесение', desc: '+65% XP, +60% душ, +6 душ/с', rarity: 'legendary', category: 'skills', icon: 'moon', mods: { xpMult: 0.65, soulsMult: 0.6, flatSoulsPerSec: 6 } },

  // ================= АНТИ-ТУРЕЛИ (20) =================
  { id: 'h_ant_01', side: 'hunter', title: 'Уклонение тени', desc: '+6% шанс увернуться от выстрела', rarity: 'common', category: 'anti_turret', icon: 'wind', mods: { turretDodgeChance: 0.06 } },
  { id: 'h_ant_02', side: 'hunter', title: 'Свинцовая броня', desc: '-7% урон от турелей', rarity: 'common', category: 'anti_turret', icon: 'shield', mods: { turretDmgTakenMult: -0.07 } },
  { id: 'h_ant_03', side: 'hunter', title: 'Резиновый плащ', desc: '+14% защита от Теслы', rarity: 'common', category: 'anti_turret', icon: 'zap', mods: { teslaResistPct: 0.14 } },
  { id: 'h_ant_04', side: 'hunter', title: 'Толстые перчатки', desc: '+16% защита от шипов', rarity: 'common', category: 'anti_turret', icon: 'shield', mods: { thornsResistPct: 0.16 } },
  { id: 'h_ant_05', side: 'hunter', title: 'Разрыв щита', desc: '+10% шанс пробить Энергощит', rarity: 'common', category: 'anti_turret', icon: 'bomb', mods: { shieldBypassChance: 0.1 } },
  { id: 'h_ant_06', side: 'hunter', title: 'Мираж', desc: '+8% уклонение от снарядов', rarity: 'common', category: 'anti_turret', icon: 'eye', mods: { turretDodgeChance: 0.08 } },
  { id: 'h_ant_07', side: 'hunter', title: 'Асбест-ткань', desc: '-9% урон от турелей', rarity: 'common', category: 'anti_turret', icon: 'shield', mods: { turretDmgTakenMult: -0.09 } },
  { id: 'h_ant_08', side: 'hunter', title: 'Изолятор', desc: '+18% защита от Теслы', rarity: 'common', category: 'anti_turret', icon: 'zap', mods: { teslaResistPct: 0.18 } },
  { id: 'h_ant_09', side: 'hunter', title: 'Дымовая завеса', desc: '+13% уклонение от снарядов', rarity: 'rare', category: 'anti_turret', icon: 'ghost', mods: { turretDodgeChance: 0.13 } },
  { id: 'h_ant_10', side: 'hunter', title: 'Отражающий панцирь', desc: '-14% урон от турелей', rarity: 'rare', category: 'anti_turret', icon: 'shield', mods: { turretDmgTakenMult: -0.14 } },
  { id: 'h_ant_11', side: 'hunter', title: 'Клетка Фарадея', desc: '+30% защита от Теслы', rarity: 'rare', category: 'anti_turret', icon: 'zap', mods: { teslaResistPct: 0.3 } },
  { id: 'h_ant_12', side: 'hunter', title: 'Огнеупорная кожа', desc: '+32% защита от шипов', rarity: 'rare', category: 'anti_turret', icon: 'flame', mods: { thornsResistPct: 0.32 } },
  { id: 'h_ant_13', side: 'hunter', title: 'Анти-купол', desc: '+22% шанс пробить Энергощит', rarity: 'rare', category: 'anti_turret', icon: 'bomb', mods: { shieldBypassChance: 0.22 } },
  { id: 'h_ant_14', side: 'hunter', title: 'Призрачная походка', desc: '+10% уклон и -8% урон башен', rarity: 'rare', category: 'anti_turret', icon: 'wind', mods: { turretDodgeChance: 0.1, turretDmgTakenMult: -0.08 } },
  { id: 'h_ant_15', side: 'hunter', title: 'Иллюзия тьмы', desc: '+20% уклонение от снарядов', rarity: 'epic', category: 'anti_turret', icon: 'ghost', mods: { turretDodgeChance: 0.2 } },
  { id: 'h_ant_16', side: 'hunter', title: 'Антиматерия', desc: '-20% урон башен и +25% пробитие щита', rarity: 'epic', category: 'anti_turret', icon: 'shield', mods: { turretDmgTakenMult: -0.2, shieldBypassChance: 0.25 } },
  { id: 'h_ant_17', side: 'hunter', title: 'Громоотвод тела', desc: '+45% защита от Теслы и шипов', rarity: 'epic', category: 'anti_turret', icon: 'zap', mods: { teslaResistPct: 0.45, thornsResistPct: 0.45 } },
  { id: 'h_ant_18', side: 'hunter', title: 'Ломатель щитов', desc: '+40% пробитие щита и +12% уклон', rarity: 'epic', category: 'anti_turret', icon: 'bomb', mods: { shieldBypassChance: 0.4, turretDodgeChance: 0.12 } },
  { id: 'h_ant_19', side: 'hunter', title: 'Астральный призрак', desc: '+28% уклонение и -24% урон башен', rarity: 'legendary', category: 'anti_turret', icon: 'crown', mods: { turretDodgeChance: 0.28, turretDmgTakenMult: -0.24 } },
  { id: 'h_ant_20', side: 'hunter', title: 'Нулевой контур', desc: '+60% анти-Тесла, +60% анти-шипы, +50% пробитие щита', rarity: 'legendary', category: 'anti_turret', icon: 'zap', mods: { teslaResistPct: 0.6, thornsResistPct: 0.6, shieldBypassChance: 0.5 } },

  // ================= ОСАДА И РАЗРУШЕНИЕ (20) =================
  { id: 'h_sie_01', side: 'hunter', title: 'Колун дверей', desc: '+12% урон по дверям', rarity: 'common', category: 'siege', icon: 'hammer', mods: { doorDmgMult: 0.12 } },
  { id: 'h_sie_02', side: 'hunter', title: 'Вандал', desc: '+14% урон по постройкам', rarity: 'common', category: 'siege', icon: 'bomb', mods: { buildingDmgMult: 0.14 } },
  { id: 'h_sie_03', side: 'hunter', title: 'Таран', desc: '+20% урон по баррикадам', rarity: 'common', category: 'siege', icon: 'hammer', mods: { barricadeDmgMult: 0.2 } },
  { id: 'h_sie_04', side: 'hunter', title: 'Ночной кошмар', desc: '+16% урон по кроватям', rarity: 'common', category: 'siege', icon: 'skull', mods: { bedDmgMult: 0.16 } },
  { id: 'h_sie_05', side: 'hunter', title: 'Ржавые ключи', desc: '+1.5с блок ремонта при спецнавыке', rarity: 'common', category: 'siege', icon: 'wrench', mods: { repairBlockSecBonus: 1.5 } },
  { id: 'h_sie_06', side: 'hunter', title: 'Лом-гигант', desc: '+15% урон по дверям', rarity: 'common', category: 'siege', icon: 'hammer', mods: { doorDmgMult: 0.15 } },
  { id: 'h_sie_07', side: 'hunter', title: 'Снос обороны', desc: '+18% урон по постройкам', rarity: 'common', category: 'siege', icon: 'bomb', mods: { buildingDmgMult: 0.18 } },
  { id: 'h_sie_08', side: 'hunter', title: 'Крушитель мебели', desc: '+26% урон по баррикадам', rarity: 'common', category: 'siege', icon: 'hammer', mods: { barricadeDmgMult: 0.26 } },
  { id: 'h_sie_09', side: 'hunter', title: 'Таранящий натиск', desc: '+24% урон по дверям', rarity: 'rare', category: 'siege', icon: 'hammer', mods: { doorDmgMult: 0.24 } },
  { id: 'h_sie_10', side: 'hunter', title: 'Взломщик баз', desc: '+28% урон по постройкам', rarity: 'rare', category: 'siege', icon: 'bomb', mods: { buildingDmgMult: 0.28 } },
  { id: 'h_sie_11', side: 'hunter', title: 'Дробитель стен', desc: '+40% урон по баррикадам', rarity: 'rare', category: 'siege', icon: 'hammer', mods: { barricadeDmgMult: 0.4 } },
  { id: 'h_sie_12', side: 'hunter', title: 'Разрыв снов', desc: '+30% урон по кроватям', rarity: 'rare', category: 'siege', icon: 'skull', mods: { bedDmgMult: 0.3 } },
  { id: 'h_sie_13', side: 'hunter', title: 'Саботаж', desc: '+3с блок ремонта', rarity: 'rare', category: 'siege', icon: 'wrench', mods: { repairBlockSecBonus: 3 } },
  { id: 'h_sie_14', side: 'hunter', title: 'Захватчик', desc: '+16% двери и +16% постройки', rarity: 'rare', category: 'siege', icon: 'swords', mods: { doorDmgMult: 0.16, buildingDmgMult: 0.16 } },
  { id: 'h_sie_15', side: 'hunter', title: 'Осадный зверь', desc: '+36% урон по дверям и +2с блок', rarity: 'epic', category: 'siege', icon: 'hammer', mods: { doorDmgMult: 0.36, repairBlockSecBonus: 2 } },
  { id: 'h_sie_16', side: 'hunter', title: 'Динамитный натиск', desc: '+42% по постройкам и +45% баррикады', rarity: 'epic', category: 'siege', icon: 'bomb', mods: { buildingDmgMult: 0.42, barricadeDmgMult: 0.45 } },
  { id: 'h_sie_17', side: 'hunter', title: 'Похититель покоя', desc: '+48% урон по кроватям', rarity: 'epic', category: 'siege', icon: 'skull', mods: { bedDmgMult: 0.48 } },
  { id: 'h_sie_18', side: 'hunter', title: 'Абсолютный снос', desc: '+28% двери, +28% постройки, +10% хил', rarity: 'epic', category: 'siege', icon: 'hammer', mods: { doorDmgMult: 0.28, buildingDmgMult: 0.28, breakHealPct: 0.1 } },
  { id: 'h_sie_19', side: 'hunter', title: 'Разрушитель общаги', desc: '+55% двери и +65% баррикады', rarity: 'legendary', category: 'siege', icon: 'crown', mods: { doorDmgMult: 0.55, barricadeDmgMult: 0.65 } },
  { id: 'h_sie_20', side: 'hunter', title: 'Убийца крепостей', desc: '+60% постройки, +70% кровати, +4.5с блок', rarity: 'legendary', category: 'siege', icon: 'bomb', mods: { buildingDmgMult: 0.6, bedDmgMult: 0.7, repairBlockSecBonus: 4.5 } },
];

export const ALL_PERKS: readonly DormPerkDef[] = [
  ...SURVIVOR_PERKS,
  ...HUNTER_PERKS,
];

const SURVIVOR_PERK_MAP: Record<string, SurvivorPerkDef> = SURVIVOR_PERKS.reduce(
  (acc, p) => {
    acc[p.id] = p;
    return acc;
  },
  {} as Record<string, SurvivorPerkDef>
);

const HUNTER_PERK_MAP: Record<string, HunterPerkDef> = HUNTER_PERKS.reduce(
  (acc, p) => {
    acc[p.id] = p;
    return acc;
  },
  {} as Record<string, HunterPerkDef>
);

const ALL_PERK_MAP: Record<string, DormPerkDef> = ALL_PERKS.reduce(
  (acc, p) => {
    acc[p.id] = p;
    return acc;
  },
  {} as Record<string, DormPerkDef>
);

export function getPerkById(id: string): DormPerkDef | null {
  return ALL_PERK_MAP[id] ?? null;
}

export function getSurvivorPerkById(id: string): SurvivorPerkDef | null {
  return SURVIVOR_PERK_MAP[id] ?? null;
}

export function getHunterPerkById(id: string): HunterPerkDef | null {
  return HUNTER_PERK_MAP[id] ?? null;
}

export function createDefaultSurvivorMods(): ComputedSurvivorModifiers {
  return {
    goldMult: 1,
    energyMult: 1,
    costDiscount: 0,
    doorHpMult: 1,
    doorArmor: 0,
    bedHpMult: 1,
    buildingHpMult: 1,
    turretDmgMult: 1,
    turretRateMult: 1,
    turretRangePct: 0,
    teslaDmgMult: 1,
    teslaRangePct: 0,
    teslaStunBonusMs: 0,
    critChance: 0,
    critDmgBonus: 0,
    frostChance: 0,
    burnDpsPct: 0,
    chainLightningChance: 0,
    repairMult: 1,
    doorRegenPct: 0,
    bedRegenPct: 0,
    overchargeCdMult: 1,
    overchargeDurBonusMs: 0,
    flashCdMult: 1,
    flashStunBonusMs: 0,
    thornsReflectMult: 1,
    shieldDurBonusMs: 0,
    trapDurBonusMs: 0,
    charmStunBonusMs: 0,
    atmGoldMult: 1,
    cloverSpeedMult: 1,
    cloverValueMult: 1,
    mineGoldMult: 1,
    consoleEnergyMult: 1,
    barricadeHpMult: 1,
    sellRefundBonus: 0,
    flatGoldPerSec: 0,
    flatEnergyPerSec: 0,
    executeLowHpPct: 0,
    antiBossDmgMult: 1,
  };
}

export function createDefaultHunterMods(): ComputedHunterModifiers {
  return {
    dmgMult: 1,
    armorPenPct: 0,
    doorDmgMult: 1,
    buildingDmgMult: 1,
    barricadeDmgMult: 1,
    bedDmgMult: 1,
    maxHpMult: 1,
    armorPct: 0,
    lifestealPct: 0,
    hpRegenPct: 0,
    altarHealMult: 1,
    killHealPct: 0,
    breakHealPct: 0,
    moveSpeedMult: 1,
    attackSpeedMult: 1,
    slowResistPct: 0,
    stunResistPct: 0,
    skillCdMult: 1,
    rageDurBonusMs: 0,
    rageDmgBonus: 0,
    dashDurBonusMs: 0,
    specialRadiusMult: 1,
    specialPowerMult: 1,
    turretDodgeChance: 0,
    turretDmgTakenMult: 1,
    teslaResistPct: 0,
    thornsResistPct: 0,
    shieldBypassChance: 0,
    repairBlockSecBonus: 0,
    soulsMult: 1,
    xpMult: 1,
    runnerHuntSpeedBonus: 0,
    flatSoulsPerSec: 0,
    flatDmg: 0,
    flatHp: 0,
    lowHpDmgBonus: 0,
  };
}

export function computeSurvivorModifiers(
  perkIds?: readonly string[]
): ComputedSurvivorModifiers {
  const acc = createDefaultSurvivorMods();
  if (!perkIds || perkIds.length === 0) return acc;

  for (const id of perkIds) {
    const perk = SURVIVOR_PERK_MAP[id];
    if (!perk) continue;
    const m = perk.mods;

    acc.goldMult += m.goldMult ?? 0;
    acc.energyMult += m.energyMult ?? 0;
    acc.costDiscount += m.costDiscount ?? 0;
    acc.doorHpMult += m.doorHpMult ?? 0;
    acc.doorArmor += m.doorArmor ?? 0;
    acc.bedHpMult += m.bedHpMult ?? 0;
    acc.buildingHpMult += m.buildingHpMult ?? 0;
    acc.turretDmgMult += m.turretDmgMult ?? 0;
    acc.turretRateMult += m.turretRateMult ?? 0;
    acc.turretRangePct += m.turretRangePct ?? 0;
    acc.teslaDmgMult += m.teslaDmgMult ?? 0;
    acc.teslaRangePct += m.teslaRangePct ?? 0;
    acc.teslaStunBonusMs += m.teslaStunBonusMs ?? 0;
    acc.critChance += m.critChance ?? 0;
    acc.critDmgBonus += m.critDmgBonus ?? 0;
    acc.frostChance += m.frostChance ?? 0;
    acc.burnDpsPct += m.burnDpsPct ?? 0;
    acc.chainLightningChance += m.chainLightningChance ?? 0;
    acc.repairMult += m.repairMult ?? 0;
    acc.doorRegenPct += m.doorRegenPct ?? 0;
    acc.bedRegenPct += m.bedRegenPct ?? 0;
    if (m.overchargeCdMult) {
      acc.overchargeCdMult *= Math.max(0.5, 1 + m.overchargeCdMult);
    }
    acc.overchargeDurBonusMs += m.overchargeDurBonusMs ?? 0;
    if (m.flashCdMult) {
      acc.flashCdMult *= Math.max(0.5, 1 + m.flashCdMult);
    }
    acc.flashStunBonusMs += m.flashStunBonusMs ?? 0;
    acc.thornsReflectMult += m.thornsReflectMult ?? 0;
    acc.shieldDurBonusMs += m.shieldDurBonusMs ?? 0;
    acc.trapDurBonusMs += m.trapDurBonusMs ?? 0;
    acc.charmStunBonusMs += m.charmStunBonusMs ?? 0;
    acc.atmGoldMult += m.atmGoldMult ?? 0;
    acc.cloverSpeedMult += m.cloverSpeedMult ?? 0;
    acc.cloverValueMult += m.cloverValueMult ?? 0;
    acc.mineGoldMult += m.mineGoldMult ?? 0;
    acc.consoleEnergyMult += m.consoleEnergyMult ?? 0;
    acc.barricadeHpMult += m.barricadeHpMult ?? 0;
    acc.sellRefundBonus += m.sellRefundBonus ?? 0;
    acc.flatGoldPerSec += m.flatGoldPerSec ?? 0;
    acc.flatEnergyPerSec += m.flatEnergyPerSec ?? 0;
    acc.executeLowHpPct += m.executeLowHpPct ?? 0;
    acc.antiBossDmgMult += m.antiBossDmgMult ?? 0;
  }

  acc.costDiscount = Math.min(0.55, acc.costDiscount);
  acc.doorArmor = Math.min(0.65, acc.doorArmor);
  acc.critChance = Math.min(0.85, acc.critChance);
  acc.frostChance = Math.min(0.85, acc.frostChance);
  acc.chainLightningChance = Math.min(0.85, acc.chainLightningChance);
  acc.overchargeCdMult = Math.max(0.45, acc.overchargeCdMult);
  acc.flashCdMult = Math.max(0.45, acc.flashCdMult);
  acc.sellRefundBonus = Math.min(0.45, acc.sellRefundBonus);
  acc.executeLowHpPct = Math.min(0.4, acc.executeLowHpPct);

  return acc;
}

export function computeHunterModifiers(
  perkIds?: readonly string[]
): ComputedHunterModifiers {
  const acc = createDefaultHunterMods();
  if (!perkIds || perkIds.length === 0) return acc;

  for (const id of perkIds) {
    const perk = HUNTER_PERK_MAP[id];
    if (!perk) continue;
    const m = perk.mods;

    acc.dmgMult += m.dmgMult ?? 0;
    acc.armorPenPct += m.armorPenPct ?? 0;
    acc.doorDmgMult += m.doorDmgMult ?? 0;
    acc.buildingDmgMult += m.buildingDmgMult ?? 0;
    acc.barricadeDmgMult += m.barricadeDmgMult ?? 0;
    acc.bedDmgMult += m.bedDmgMult ?? 0;
    acc.maxHpMult += m.maxHpMult ?? 0;
    acc.armorPct += m.armorPct ?? 0;
    acc.lifestealPct += m.lifestealPct ?? 0;
    acc.hpRegenPct += m.hpRegenPct ?? 0;
    acc.altarHealMult += m.altarHealMult ?? 0;
    acc.killHealPct += m.killHealPct ?? 0;
    acc.breakHealPct += m.breakHealPct ?? 0;
    acc.moveSpeedMult += m.moveSpeedMult ?? 0;
    acc.attackSpeedMult += m.attackSpeedMult ?? 0;
    acc.slowResistPct += m.slowResistPct ?? 0;
    acc.stunResistPct += m.stunResistPct ?? 0;
    if (m.skillCdMult) {
      acc.skillCdMult *= Math.max(0.5, 1 + m.skillCdMult);
    }
    acc.rageDurBonusMs += m.rageDurBonusMs ?? 0;
    acc.rageDmgBonus += m.rageDmgBonus ?? 0;
    acc.dashDurBonusMs += m.dashDurBonusMs ?? 0;
    acc.specialRadiusMult += m.specialRadiusMult ?? 0;
    acc.specialPowerMult += m.specialPowerMult ?? 0;
    acc.turretDodgeChance += m.turretDodgeChance ?? 0;
    if (m.turretDmgTakenMult) {
      acc.turretDmgTakenMult *= Math.max(0.5, 1 + m.turretDmgTakenMult);
    }
    acc.teslaResistPct += m.teslaResistPct ?? 0;
    acc.thornsResistPct += m.thornsResistPct ?? 0;
    acc.shieldBypassChance += m.shieldBypassChance ?? 0;
    acc.repairBlockSecBonus += m.repairBlockSecBonus ?? 0;
    acc.soulsMult += m.soulsMult ?? 0;
    acc.xpMult += m.xpMult ?? 0;
    acc.runnerHuntSpeedBonus += m.runnerHuntSpeedBonus ?? 0;
    acc.flatSoulsPerSec += m.flatSoulsPerSec ?? 0;
    acc.flatDmg += m.flatDmg ?? 0;
    acc.flatHp += m.flatHp ?? 0;
    acc.lowHpDmgBonus += m.lowHpDmgBonus ?? 0;
  }

  acc.armorPenPct = Math.min(0.75, acc.armorPenPct);
  acc.armorPct = Math.min(0.6, acc.armorPct);
  acc.lifestealPct = Math.min(0.65, acc.lifestealPct);
  acc.slowResistPct = Math.min(0.85, acc.slowResistPct);
  acc.stunResistPct = Math.min(0.85, acc.stunResistPct);
  acc.skillCdMult = Math.max(0.45, acc.skillCdMult);
  acc.turretDodgeChance = Math.min(0.55, acc.turretDodgeChance);
  acc.turretDmgTakenMult = Math.max(0.45, acc.turretDmgTakenMult);
  acc.teslaResistPct = Math.min(0.75, acc.teslaResistPct);
  acc.thornsResistPct = Math.min(0.85, acc.thornsResistPct);
  acc.shieldBypassChance = Math.min(0.75, acc.shieldBypassChance);

  return acc;
}

export function computePerkModifiers(
  survivorPerkIds?: readonly string[],
  hunterPerkIds?: readonly string[]
): ComputedPerkModifiers {
  return {
    survivor: computeSurvivorModifiers(survivorPerkIds),
    hunter: computeHunterModifiers(hunterPerkIds),
  };
}

function pickWeightedPerk(pool: readonly DormPerkDef[]): DormPerkDef | null {
  if (pool.length === 0) return null;
  const totalWeight = pool.reduce(
    (sum, perk) => sum + PERK_RARITY_META[perk.rarity].weight,
    0
  );
  let roll = Math.random() * totalWeight;
  for (const perk of pool) {
    roll -= PERK_RARITY_META[perk.rarity].weight;
    if (roll <= 0) return perk;
  }
  return pool[0];
}

export function rollPerkChoices(
  side: PerkSide,
  ownedIds: readonly string[],
  count = 3,
  allowedRarities?: readonly PerkRarity[]
): string[] {
  const ownedSet = new Set(ownedIds);
  const source: readonly DormPerkDef[] =
    side === 'survivor' ? SURVIVOR_PERKS : HUNTER_PERKS;

  let available = source.filter(
    (p) =>
      !ownedSet.has(p.id) &&
      (!allowedRarities || allowedRarities.includes(p.rarity))
  );

  if (available.length < count) {
    available = source.filter((p) => !ownedSet.has(p.id));
  }

  const picked: string[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < count; i += 1) {
    const remaining = available.filter((p) => !usedIds.has(p.id));
    if (remaining.length === 0) break;
    const chosen = pickWeightedPerk(remaining);
    if (!chosen) break;
    picked.push(chosen.id);
    usedIds.add(chosen.id);
  }

  return picked;
}

export function pickRandomSinglePerkId(
  side: PerkSide,
  ownedIds: readonly string[],
  allowedRarities?: readonly PerkRarity[]
): string | null {
  const res = rollPerkChoices(side, ownedIds, 1, allowedRarities);
  return res[0] ?? null;
}