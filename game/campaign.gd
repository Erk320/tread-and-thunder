class_name Campaign
# The missions (data/missions.json) and what the player has reached in them. Medals: 1 finished, 2 no tank lost, 4 the extra task.
const DONE := 1
const WHOLE := 2
const EXTRA := 4

static func all() -> Array:
	return Art.json("missions").missions

static func mission(id: String) -> Dictionary:
	for m in all(): if m.id == id: return m
	return {}

static func number(id: String) -> int:
	for i in all().size(): if all()[i].id == id: return i
	return -1

static func medals(i: int) -> int:
	return int(Settings.medals[i]) if i < Settings.medals.size() else 0

static func count(i: int) -> int:
	var m := medals(i)
	return (m & 1) + (m >> 1 & 1) + (m >> 2 & 1)

static func total() -> int:
	var n := 0
	for i in range(1, all().size()): n += count(i)
	return n

# the training is always open; every other mission needs the one before it
static func open(i: int) -> bool:
	return i <= 1 or medals(i - 1) & DONE > 0

static func next() -> int: # the first one that is not finished
	for i in range(1, all().size()): if not medals(i) & DONE: return i
	return all().size() - 1

# writes down the result of a mission; returns the medals that are new
static func bank(id: String, res: Dictionary) -> int:
	var i := number(id)
	if i < 0 or not res.won: return 0
	var got := DONE | (WHOLE if res.deaths == 0 else 0) | (EXTRA if res.bonus else 0)
	if i == 0: got = DONE
	while Settings.medals.size() < all().size(): Settings.medals.append(0)
	var fresh := got & ~int(Settings.medals[i])
	Settings.medals[i] = int(Settings.medals[i]) | got
	return fresh
