"""Achievement tiers: Snake ghost loops, Pac-Santa flawless levels and Flappy Santa deliveries.

Ids remain stable so previously earned badges are preserved.
"""

GAME = "snake"

CATALOG = {
    f"{GAME}:loops:1": {
        "image": "badges/nidhogg.png",
        "track": "loops",
        "tier": 1,
        "name": "Nidhogg",
        "snark": "Du bed dig selv i halen. Med vilje. Systemets AI har oprettet en mappe med titlen 'Bekymrende hobbyer'. Et sted sidder en drage og tager noter.",
        "reward": "Belønning: Én løkke, du kan kalde din egen. Synd, at det er den eneste.",
    },
    f"{GAME}:loops:2": {
        "image": "badges/ouroboros.png",
        "track": "loops",
        "tier": 2,
        "name": "Ouroboros",
        "snark": "To løkker, begge åbne, begge på kryds. Du spiser dig selv i stereo, og systemets AI håber høfligt, at du har en plan. Det tror den ikke, du har. Se dig lige: en cirkel af ren selvforkælelse.",
        "reward": "Belønning: En hat af gyldne slangeskæl. Den passer desværre.",
    },
    f"{GAME}:loops:3": {
        "image": "badges/jormungandr.png",
        "track": "loops",
        "tier": 3,
        "name": "Midgårdsormen",
        "snark": "Tre løkker. Du har viklet hele banen om dig som et halstørklæde på en slange, der burde vide bedre. Midgård skælver. Guderne samles. Systemets AI er blevet tavs. Det er aldrig sket før. Vi er fulde af ærefrygt. Du er Ragnarok, og det klæder dig.",
        "reward": "Belønning: Midgårdsormens ring. Tag den på, og havet rejser sig for at møde dig.",
    },
    "pac-santa:flawless:1": {
        "image": "badges/buckler.png",
        "track": "flawless",
        "tier": 1,
        "name": "Buckler",
        "snark": "En hel bane uden at blive fanget. Spøgelserne påstår, at de lod dig vinde. Systemets AI har noteret det som 'held' og går videre.",
        "reward": "Belønning: Et lille skjold. Det dækker næsten maven.",
    },
    "pac-santa:flawless:2": {
        "image": "badges/aegis.png",
        "track": "flawless",
        "tier": 2,
        "name": "Aegis",
        "snark": "To baner i træk uden en skramme. Spøgelserne holder krisemøde i spøgelseshuset. Systemets AI overvejer at kalde det dygtighed, men vil ikke forhaste sig.",
        "reward": "Belønning: Zeus' skjold, lånt uden at spørge. Lever det tilbage før jul.",
    },
    "pac-santa:flawless:3": {
        "image": "badges/aegishjalmur.png",
        "track": "flawless",
        "tier": 3,
        "name": "Ægishjálmur",
        "snark": "Tre baner, nul liv tabt. Spøgelserne har opgivet og spiser nu selv småkagerne. Systemets AI har slået op, hvad 'urørlig' betyder, og fundet dit billede.",
        "reward": "Belønning: Rædselshjelmen. Den, der bærer den, skræmmer selv julemanden.",
    },
    "flappy-santa:delivery:1": {
        "image": "badges/ratatosk.png",
        "track": "delivery",
        "tier": 1,
        "name": "Ratatosk",
        "snark": "Én gave, én skorsten, én bonusrunde. Egernet i Yggdrasil bærer normalt kun sladder mellem ørnen og dragen, og selv det leverer det hurtigere end dig. Systemets AI har registreret leveringen som 'formentlig tilsigtet'.",
        "reward": "Belønning: En agern med en besked i. Beskeden er uhøflig.",
    },
    "flappy-santa:delivery:2": {
        "image": "badges/hermod.png",
        "track": "delivery",
        "tier": 2,
        "name": "Hermod",
        "snark": "To skorstene i samme runde over tagene. Hermod red ni nætter til Hel på Sleipner for at levere ét budskab. Du klarede to på et par sekunder og har stadig kun fire ben under kanen. Systemets AI spørger ikke ind til det.",
        "reward": "Belønning: Gudernes budbringerkappe. Den flagrer imponerende, også når du rammer ved siden af.",
    },
    "flappy-santa:delivery:3": {
        "image": "badges/hugin-munin.png",
        "track": "delivery",
        "tier": 3,
        "name": "Hugin & Munin",
        "snark": "Tre skorstene, tre fuldtræffere, én runde. Odins ravne flyver over hele verden hver dag og hvisker alt, de ser, i hans øre. I dag hviskede de kun om dig. Systemets AI har trukket sig tilbage i ærbødighed og er lidt bange for fuglene.",
        "reward": "Belønning: To ravne på skulderen. Tanke og Minde. De husker også, hvor du skyldte gaver sidste år.",
    },
    "reindeer-rush:nightmares:1": {
        "image": "badges/mara.png",
        "track": "nightmares",
        "tier": 1,
        "name": "Mara",
        "snark": "Du slap ud af et mareridt. Maren, der rider sovende om natten, sidder nu og surmuler på sengekanten. Systemets AI har registreret det som 'uroligt søvnmønster' og lagt en kamillete frem.",
        "reward": "Belønning: Én nats søvn. Ikke en god en, men en.",
    },
    "reindeer-rush:nightmares:2": {
        "image": "badges/nott.png",
        "track": "nightmares",
        "tier": 2,
        "name": "Nótt",
        "snark": "To mareridt i samme løb, og du løb fra dem begge. Natten selv kører over himlen på sin sorte hest og spørger, hvem den rødnæsede er. Systemets AI har slukket lyset for at se, om det hjælper. Det hjælper ikke, næsen lyser stadig.",
        "reward": "Belønning: Rimfaxes manke. Den drypper dug, så pas på hynderne.",
    },
    "reindeer-rush:nightmares:3": {
        "image": "badges/dagr.png",
        "track": "nightmares",
        "tier": 3,
        "name": "Dagr",
        "snark": "Tre mareridt, tre flugter, ét løb. Rudolph er vågen. Dagen rider ud over himlen, og manen fra hans hest lyser hele verden op. Systemets AI har trukket gardinerne fra og står og blinker. Den havde ikke regnet med, at du ville vågne.",
        "reward": "Belønning: Skinfaxe at ride på. Han er hurtigere end en kane og spørger aldrig efter vejen.",
    },
}


def tier_for(achievement_id):
    """The catalogue entry for an id, or None if the id is unknown."""
    return CATALOG.get(achievement_id)


def highest_tiers(achievement_ids):
    """Keep only the highest reached tier per track, in catalogue order."""
    best = {}
    for aid in achievement_ids:
        entry = tier_for(aid)
        if entry is None:
            continue
        track = aid.rsplit(":", 1)[0]  # game:track, so two games may share a track name
        current = best.get(track)
        if current is None or entry["tier"] > CATALOG[current]["tier"]:
            best[track] = aid
    return [aid for aid in CATALOG if aid in best.values()]
