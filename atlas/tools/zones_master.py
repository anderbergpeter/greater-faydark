# Master table of Project 1999 zones: short name -> (long name, continent, type, expansion, biome)
# expansion: 0 = Classic, 1 = Kunark, 2 = Velious
Z = {}
def add(cont, typ, exp, rows):
    for r in rows:
        short, long_, biome = r
        Z[short] = dict(short=short, long=long_, cont=cont, type=typ, exp=exp, biome=biome)

add('antonica', 'outdoor', 0, [
 ('arena', 'The Arena', 'plains'), ('beholder', 'Gorge of King Xorbb', 'hills'),
 ('ecommons', 'East Commonlands', 'plains'), ('eastkarana', 'Eastern Plains of Karana', 'plains'),
 ('everfrost', 'Everfrost Peaks', 'snow'), ('highpass', 'Highpass Hold', 'hills'),
 ('innothule', 'Innothule Swamp', 'swamp'), ('kithicor', 'Kithicor Forest', 'forest'),
 ('lakerathe', 'Lake Rathetear', 'lake'), ('lavastorm', 'Lavastorm Mountains', 'lava'),
 ('misty', 'Misty Thicket', 'forest'), ('nektulos', 'Nektulos Forest', 'darkforest'),
 ('nro', 'Northern Desert of Ro', 'desert'), ('northkarana', 'Northern Plains of Karana', 'plains'),
 ('oasis', 'Oasis of Marr', 'desert'), ('qeytoqrg', 'Qeynos Hills', 'hills'),
 ('rathemtn', 'Rathe Mountains', 'mountain'), ('sro', 'Southern Desert of Ro', 'desert'),
 ('southkarana', 'Southern Plains of Karana', 'plains'), ('feerrott', 'The Feerrott', 'swamp'),
 ('commons', 'West Commonlands', 'plains'), ('qey2hh1', 'Western Plains of Karana', 'plains'),
])
add('antonica', 'city', 0, [
 ('grobb', 'Grobb', 'city'), ('halas', 'Halas', 'city'),
 ('neriaka', 'Neriak Foreign Quarter', 'city'), ('neriakb', 'Neriak Commons', 'city'), ('neriakc', 'Neriak Third Gate', 'city'),
 ('freporte', 'East Freeport', 'city'), ('freportn', 'North Freeport', 'city'), ('freportw', 'West Freeport', 'city'),
 ('qeynos', 'South Qeynos', 'city'), ('qeynos2', 'North Qeynos', 'city'), ('oggok', 'Oggok', 'city'),
 ('rivervale', 'Rivervale', 'city'), ('qrg', 'Surefall Glade', 'city'),
])
add('antonica', 'dungeon', 0, [
 ('befallen', 'Befallen', 'dungeon'), ('blackburrow', 'Blackburrow', 'dungeon'), ('cazicthule', 'Lost Temple of Cazic-Thule', 'dungeon'),
 ('runnyeye', 'Runnyeye Citadel', 'dungeon'), ('highkeep', 'High Keep', 'dungeon'), ('gukbottom', 'Lower Guk', 'dungeon'),
 ('soldungb', "Nagafen's Lair (Sol B)", 'lava'), ('najena', 'Najena', 'dungeon'), ('permafrost', 'Permafrost Keep', 'snow'),
 ('qcat', 'Qeynos Aqueducts', 'dungeon'), ('soldunga', "Solusek's Eye (Sol A)", 'lava'), ('paw', 'Splitpaw Lair', 'dungeon'),
 ('soltemple', 'Temple of Solusek Ro', 'dungeon'), ('guktop', 'Upper Guk', 'dungeon'),
])
add('odus', 'outdoor', 0, [
 ('tox', 'Toxxulia Forest', 'forest'), ('kerraridge', 'Kerra Isle', 'plains'), ('stonebrunt', 'Stonebrunt Mountains', 'mountain'),
])
add('odus', 'city', 0, [ ('erudnext', 'Erudin', 'city'), ('erudnint', 'Erudin Palace', 'city'), ('paineel', 'Paineel', 'city') ])
add('odus', 'dungeon', 0, [ ('warrens', 'The Warrens', 'dungeon'), ('hole', 'The Hole', 'dungeon') ])
add('faydwer', 'outdoor', 0, [
 ('butcher', 'Butcherblock Mountains', 'hills'), ('cauldron', "Dagnor's Cauldron", 'lake'), ('gfaydark', 'Greater Faydark', 'forest'),
 ('lfaydark', 'Lesser Faydark', 'forest'), ('steamfont', 'Steamfont Mountains', 'hills'),
])
add('faydwer', 'city', 0, [
 ('akanon', "Ak'Anon", 'city'), ('felwithea', 'Northern Felwithe', 'city'), ('felwitheb', 'Southern Felwithe', 'city'),
 ('kaladima', 'South Kaladim', 'city'), ('kaladimb', 'North Kaladim', 'city'),
])
add('faydwer', 'dungeon', 0, [
 ('crushbone', 'Clan Crushbone', 'dungeon'), ('kedge', 'Kedge Keep', 'water'), ('mistmoore', 'Castle Mistmoore', 'dungeon'), ('unrest', 'Estate of Unrest', 'dungeon'),
])
add('ocean', 'ocean', 0, [ ('oot', 'Ocean of Tears', 'ocean'), ('erudsxing', "Erud's Crossing", 'ocean') ])
add('ocean', 'ocean', 1, [ ('timorous', 'Timorous Deep', 'ocean') ])
add('ocean', 'ocean', 2, [ ('iceclad', 'Iceclad Ocean', 'snow') ])
add('kunark', 'outdoor', 1, [
 ('burningwood', 'Burning Woods', 'deadforest'), ('dreadlands', 'Dreadlands', 'plains'), ('emeraldjungle', 'Emerald Jungle', 'jungle'),
 ('fieldofbone', 'Field of Bone', 'desert'), ('firiona', 'Firiona Vie', 'jungle'), ('frontiermtns', 'Frontier Mountains', 'mountain'),
 ('lakeofillomen', 'Lake of Ill Omen', 'lake'), ('overthere', 'The Overthere', 'plains'), ('skyfire', 'Skyfire Mountains', 'lava'),
 ('swampofnohope', 'Swamp of No Hope', 'swamp'), ('trakanon', "Trakanon's Teeth", 'jungle'), ('warslikswood', 'Warsliks Woods', 'forest'),
])
add('kunark', 'city', 1, [ ('cabeast', 'East Cabilis', 'city'), ('cabwest', 'West Cabilis', 'city') ])
add('kunark', 'dungeon', 1, [
 ('chardok', 'Chardok', 'dungeon'), ('citymist', 'City of Mist', 'dungeon'), ('dalnir', 'Crypt of Dalnir', 'dungeon'),
 ('charasis', 'Howling Stones', 'dungeon'), ('kaesora', 'Kaesora', 'dungeon'), ('karnor', "Karnor's Castle", 'dungeon'),
 ('kurn', "Kurn's Tower", 'dungeon'), ('nurga', 'Mines of Nurga', 'dungeon'), ('sebilis', 'Old Sebilis', 'dungeon'),
 ('droga', 'Temple of Droga', 'dungeon'), ('veeshan', "Veeshan's Peak", 'lava'),
])
add('velious', 'outdoor', 2, [
 ('cobaltscar', 'Cobalt Scar', 'tundra'), ('eastwastes', 'Eastern Wastes', 'snow'), ('greatdivide', 'The Great Divide', 'snow'),
 ('wakening', 'The Wakening Land', 'tundra'), ('westwastes', 'Western Wastes', 'snow'),
])
add('velious', 'city', 2, [
 ('thurgadina', 'Thurgadin', 'city'), ('thurgadinb', 'Icewell Keep', 'city'), ('kael', 'Kael Drakkel', 'city'), ('skyshrine', 'Skyshrine', 'city'),
])
add('velious', 'dungeon', 2, [
 ('crystal', 'Crystal Caverns', 'snow'), ('necropolis', 'Dragon Necropolis', 'dungeon'), ('sirens', "Siren's Grotto", 'water'),
 ('sleeper', "Sleeper's Tomb", 'dungeon'), ('templeveeshan', 'Temple of Veeshan', 'dungeon'), ('frozenshadow', 'Tower of Frozen Shadow', 'dungeon'),
 ('velketor', "Velketor's Labyrinth", 'snow'),
])
add('planes', 'plane', 0, [ ('fearplane', 'Plane of Fear', 'plane'), ('hateplane', 'Plane of Hate', 'plane'), ('airplane', 'Plane of Sky', 'plane') ])
add('planes', 'plane', 2, [ ('growthplane', 'Plane of Growth', 'plane'), ('mischiefplane', 'Plane of Mischief', 'plane') ])

# Project 1999 wiki page title per short name
WIKI = {
 'beholder': "Beholder's Maze", 'ecommons': 'East Commonlands', 'commons': 'West Commonlands',
 'eastkarana': 'Eastern Plains of Karana', 'northkarana': 'Northern Plains of Karana', 'southkarana': 'Southern Karana',
 'qey2hh1': 'Western Plains of Karana', 'everfrost': 'Everfrost Peaks', 'nro': 'Northern Desert of Ro', 'sro': 'Southern Desert of Ro',
 'neriaka': 'Neriak', 'neriakb': 'Neriak', 'neriakc': 'Neriak', 'freporte': 'Freeport', 'freportn': 'Freeport', 'freportw': 'Freeport',
 'qeynos': 'Qeynos', 'qeynos2': 'Qeynos', 'cazicthule': 'Cazic Thule', 'soldungb': "Nagafen's Lair", 'soldunga': "Solusek's Eye",
 'soltemple': 'The Temple of Solusek Ro', 'permafrost': 'Permafrost', 'tox': 'Toxxulia Forest', 'kerraridge': 'Kerra Isle',
 'erudnext': 'Erudin', 'erudnint': 'Erudin Palace', 'hole': 'The Hole', 'warrens': 'The Warrens',
 'felwithea': 'Felwithe', 'felwitheb': 'Felwithe', 'kaladima': 'Kaladim', 'kaladimb': 'Kaladim', 'crushbone': 'Crushbone',
 'mistmoore': 'Mistmoore Castle', 'unrest': 'The Estate of Unrest', 'cauldron': "Dagnor's Cauldron", 'oot': 'Ocean of Tears',
 'erudsxing': "Erud's Crossing", 'timorous': 'Timorous Deep', 'iceclad': 'Iceclad Ocean',
 'burningwood': 'Burning Wood', 'overthere': 'The Overthere', 'cabeast': 'Cabilis', 'cabwest': 'Cabilis', 'dalnir': 'Dalnir',
 'charasis': 'Howling Stones', 'sebilis': 'Old Sebilis', 'droga': 'Temple of Droga', 'nurga': 'Mines of Nurga', 'veeshan': "Veeshan's Peak",
 'greatdivide': 'The Great Divide', 'wakening': 'Wakening Land', 'thurgadina': 'Thurgadin', 'thurgadinb': 'Icewell Keep',
 'kael': 'Kael Drakkal', 'frozenshadow': 'Tower of Frozen Shadow', 'velketor': "Velketor's Labyrinth", 'sleeper': "Sleeper's Tomb",
 'sirens': "Siren's Grotto", 'templeveeshan': 'Temple of Veeshan', 'necropolis': 'Dragon Necropolis', 'crystal': 'Crystal Caverns',
 'airplane': 'Plane of Sky', 'fearplane': 'Plane of Fear', 'hateplane': 'Plane of Hate', 'growthplane': 'Plane of Growth', 'mischiefplane': 'Plane of Mischief',
 'paw': 'Splitpaw Lair', 'runnyeye': 'Runnyeye Citadel', 'highkeep': 'High Keep', 'gukbottom': 'Lower Guk', 'guktop': 'Upper Guk',
 'lavastorm': 'Lavastorm Mountains', 'rathemtn': 'Rathe Mountains', 'qeytoqrg': 'Qeynos Hills', 'lakerathe': 'Lake Rathetear',
 'kithicor': 'Kithicor Forest', 'nektulos': 'Nektulos Forest', 'misty': 'Misty Thicket', 'innothule': 'Innothule Swamp', 'feerrott': 'The Feerrott',
 'oasis': 'Oasis of Marr', 'arena': 'The Arena', 'highpass': 'Highpass Hold', 'butcher': 'Butcherblock Mountains', 'gfaydark': 'Greater Faydark',
 'lfaydark': 'Lesser Faydark', 'steamfont': 'Steamfont Mountains', 'kedge': 'Kedge Keep', 'akanon': "Ak'Anon", 'paineel': 'Paineel',
 'stonebrunt': 'Stonebrunt Mountains', 'fieldofbone': 'Field of Bone', 'firiona': 'Firiona Vie', 'frontiermtns': 'Frontier Mountains',
 'lakeofillomen': 'Lake of Ill Omen', 'skyfire': 'Skyfire Mountains', 'swampofnohope': 'Swamp of No Hope', 'trakanon': "Trakanon's Teeth",
 'warslikswood': 'Warsliks Woods', 'emeraldjungle': 'Emerald Jungle', 'dreadlands': 'Dreadlands', 'chardok': 'Chardok', 'citymist': 'City of Mist',
 'kaesora': 'Kaesora', 'karnor': "Karnor's Castle", 'kurn': "Kurn's Tower", 'cobaltscar': 'Cobalt Scar', 'eastwastes': 'Eastern Wastes',
 'westwastes': 'Western Wastes', 'skyshrine': 'Skyshrine', 'befallen': 'Befallen', 'blackburrow': 'Blackburrow', 'najena': 'Najena', 'qcat': 'Qeynos Aqueducts',
 'grobb': 'Grobb', 'halas': 'Halas', 'oggok': 'Oggok', 'rivervale': 'Rivervale', 'qrg': 'Surefall Glade',
}

# Boat / special travel connections as they exist on Project 1999 (not in the zone-line tables)
BOATS = [
 ('freporte', 'oot', 'Boat: Freeport docks'), ('oot', 'butcher', 'Boat: Butcherblock docks'),
 ('qeynos', 'erudsxing', 'Boat: Qeynos docks'), ('erudsxing', 'erudnext', 'Boat: Erudin docks'),
 ('oasis', 'timorous', "Boat: Maiden's Voyage"), ('timorous', 'overthere', 'Boat: Overthere docks'),
 ('butcher', 'timorous', 'Boat: Bloated Belly'), ('timorous', 'firiona', 'Boat: Firiona Vie docks'),
 ('nro', 'iceclad', 'Boat: Icebreaker to Velious'),
]
SPECIAL = [
 ('erudnext', 'erudnint', 'Teleporter'),
 ('feerrott', 'fearplane', 'Portal (Plane of Fear)'),
 ('freporte', 'airplane', 'Tholuxe Paells (Freeport docks)'),
 ('lavastorm', 'hateplane', 'Fuligan Soulstone / Alter Plane: Hate'),
 ('wakening', 'growthplane', 'Portal atop the tower (Plane of Growth)'),
 ('templeveeshan', 'mischiefplane', 'Portal in the northern wing (Plane of Mischief)'),
 ('skyshrine', 'cobaltscar', 'Portal in Skyshrine'),
]
# one-way exits
ONEWAY = [
 ('mischiefplane', 'cobaltscar', 'Exit portal to Cobalt Scar'),
]
