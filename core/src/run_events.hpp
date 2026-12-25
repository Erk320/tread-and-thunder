// The random events of a Survival run. Included by survival.hpp; numbers and places are in game/data/runs.json.
// Every event: a warning of 10 to 20 seconds, never on a boss wave, never two at once, nobody gets locked in,
// and it leaves something behind. Whenever tiles change, clear_out() makes sure that everybody can still drive home.
#pragma once

namespace tt {
inline Pt along(const std::vector<Pt> &line, double s) { // the point after s units of this line
	for (size_t i = 1; i < line.size(); i++) {
		const double l = dist(line[i - 1].x, line[i - 1].y, line[i].x, line[i].y);
		if (s <= l || i + 1 == line.size()) { const double k = l > 0 ? clampd(s / l, 0, 1) : 0; return { line[i - 1].x + (line[i].x - line[i - 1].x) * k, line[i - 1].y + (line[i].y - line[i - 1].y) * k }; }
		s -= l;
	}
	return line.empty() ? Pt{} : line.back();
}
inline double length_of(const std::vector<Pt> &line) { double l = 0; for (size_t i = 1; i < line.size(); i++) l += dist(line[i - 1].x, line[i - 1].y, line[i].x, line[i].y); return l; }
inline double from_line2(const std::vector<Pt> &line, double x, double y) { double b = 1e18; for (size_t i = 1; i < line.size(); i++) b = std::min(b, point_seg_dist2(x, y, line[i - 1].x, line[i - 1].y, line[i].x, line[i].y)); return b; }

// ---------- which events, and when ----------
inline void Survival::draw_events() {
	plan.clear(); ev = -1; ev_stage = ST_NONE; ev_t = ev_spot = ev_wave = ev_seen = 0;
	rain = fog = flood = wind = quake = lever = bigger = train_x = train_v = tx = ty = 0;
	train_stopped = train_gone = false; engine = -1; for (int &w : wagons) w = -1;
	pools.clear(); ev_line.clear(); cars.clear(); roofs_open = 0;
	for (const Json &p : S.ev[RE_STORM]["pools"].arr) pools.push_back({ p[0].n() * TILE, p[1].n() * TILE, p[2].n() * TILE, p[3].n() * TILE });
	auto fits = [&](int which, int w) { // the whole event stays clear of boss waves
		const RunEventDef &d = S.event[which];
		if (w < std::max(S.first_wave, d.first) || w > d.last) return false;
		for (int k = 0; k < d.lasts; k++) if ((w + k) % S.boss_every == 0) return false;
		return true;
	};
	if (run.event == -2) return;
	if (run.event >= 0) {
		int w = run.event_wave;
		if (w <= 0) for (w = 1; w < 99 && !fits(run.event, w);) w++;
		plan.push_back({ run.event, w });
		return;
	}
	const double r = rng.next();
	const int want = r < S.none ? 0 : r < S.none + S.one ? 1 : 2;
	std::vector<int> deck;
	for (int i : shuffled(RE_COUNT)) if (run.deck >> i & 1) deck.push_back(i);
	for (int which : deck) {
		if (int(plan.size()) >= want) break;
		std::vector<int> ok;
		for (int w = 1; w <= S.event[which].last; w++) {
			bool good = fits(which, w);
			for (const Plan &p : plan) if (w < p.wave + S.event[p.which].lasts - 1 + S.gap && p.wave < w + S.event[which].lasts - 1 + S.gap) good = false;
			if (good) ok.push_back(w);
		}
		if (!ok.empty()) plan.push_back({ which, ok[size_t(rng.below(int(ok.size())))] });
	}
	std::sort(plan.begin(), plan.end(), [](const Plan &a, const Plan &b) { return a.wave < b.wave; });
	// long runs: every stretch between two bosses has its own chance. Weather can come back, what changes the map happens once.
	for (int from = S.late_from; from < 120; from += S.boss_every) {
		const double luck = rng.next(), pick = rng.next();
		const int start = rng.below(S.boss_every);
		if (luck >= S.late_chance) continue;
		std::vector<int> can;
		int free = 0, last = -1;
		for (const Plan &p : plan) { free = std::max(free, p.wave + S.event[p.which].lasts - 1 + S.gap); last = p.which; }
		for (int k = 0; k < RE_COUNT; k++) {
			bool used = false;
			for (const Plan &p : plan) used = used || p.which == k;
			if (k != last && (!used || std::find(S.late_again.begin(), S.late_again.end(), k) != S.late_again.end())) can.push_back(k);
		}
		if (can.empty()) continue;
		const int which = can[size_t(pick * double(can.size()))];
		for (int k = 0; k < S.boss_every; k++) {
			const int w = from + (start + k) % S.boss_every;
			if (w < free || w / S.boss_every != (w + S.event[which].lasts - 1) / S.boss_every || w % S.boss_every == 0) continue;
			plan.push_back({ which, w });
			break;
		}
	}
}
inline void Survival::event_for_wave() {
	if (ev >= 0) return;
	for (const Plan &p : plan) if (p.wave == wave) { begin_event(p.which); return; }
}
inline void Survival::begin_event(int which) {
	const RunEventDef &d = S.event[which];
	ev = which; ev_stage = ST_ALARM; ev_t = d.warn; ev_wave = std::max(1, wave); ev_line.clear(); ev_cleared_ = 0;
	quakes_ = 0; bolt_t = 0; lever = 0; train_stopped = train_gone = false; plane_front_ = 0; plane_hit_.reset();
	if (which == RE_CRASH) {
		const Json &lines = S.ev[RE_CRASH]["lines"];
		ev_spot = rng.below(int(lines.size()));
		const Json &q = lines[ev_spot];
		const double a = q[2].n() * PI / 180, l = q[3].n() * TILE;
		ev_line = { { q[0].n() * TILE, q[1].n() * TILE }, { q[0].n() * TILE + std::cos(a) * l, q[1].n() * TILE + std::sin(a) * l } };
	} else if (which == RE_TORNADO) { ev_spot = rng.below(int(S.tornado_paths.size())); ev_line = S.tornado_paths[size_t(ev_spot)]; tx = ev_line[0].x; ty = ev_line[0].y; }
	else if (which == RE_SINKHOLE) { ev_spot = rng.below(int(S.cracks.size())); ev_line = S.cracks[size_t(ev_spot)].line; }
	else if (which == RE_FOG) ev_spot = std::max(0, pick_gate());
	emit(EV_RUN_ALARM, ev_line.empty() ? 0 : ev_line.back().x, ev_line.empty() ? 0 : ev_line.back().y, which, d.warn, 0, ev_spot);
}
// Its machines take the place of others, so an event wave is not bigger than a normal one.
inline void Survival::add_event_machines(std::vector<std::pair<int, int>> &groups) {
	event_groups_.clear();
	if (ev < 0 || wave - ev_wave >= S.event[ev].lasts) return;
	const RunEventDef &d = S.event[ev];
	const int n = d.count + std::max(0, (wave - d.first) / 4);
	double pay = n * S.machines[size_t(d.enemy)].cost, budget = 0;
	for (const auto &g : groups) if (!S.machines[size_t(g.first)].boss) budget += g.second * S.machines[size_t(g.first)].cost;
	pay = std::min(pay, budget * 0.6);
	for (int guard = 0; pay > 0 && guard < 400; guard++) {
		std::vector<size_t> can;
		for (size_t i = 0; i < groups.size(); i++) if (groups[i].second > 0 && !S.machines[size_t(groups[i].first)].boss) can.push_back(i);
		if (can.empty()) break;
		auto &g = groups[can[size_t(rng.below(int(can.size())))]];
		g.second--; pay -= S.machines[size_t(g.first)].cost;
	}
	groups.erase(std::remove_if(groups.begin(), groups.end(), [](const std::pair<int, int> &g) { return g.second <= 0; }), groups.end());
	const int size = ev == RE_TORNADO || ev == RE_FOG ? 2 : ev == RE_CRASH && wave == ev_wave ? n : 1;
	for (int left = n; left > 0; left -= size) {
		Group g;
		g.ids.assign(size_t(std::min(size, left)), d.enemy);
		g.when = ev == RE_CRASH ? (wave == ev_wave ? WHEN_WRECK : WHEN_ANY) : WHEN_GOING;
		event_groups_.push_back(g);
	}
}
// true = these do not come through a gate, they are already here
inline bool Survival::spawn_event_group(const Group &g) {
	const int m = g.ids[0];
	if (m == M_KITE) {
		if (ev != RE_TORNADO || ev_stage != ST_GOING) return true; // no wind, no Kites
		const double a = std::atan2(ty - me().y, tx - me().x) + rng.range(-0.5, 0.5);
		for (size_t k = 0; k < g.ids.size(); k++) spawn_mob(m, clampd(me().x + std::cos(a + k * 0.2) * 760, 90, world.w * TILE - 90), clampd(me().y + std::sin(a + k * 0.2) * 760, 90, world.h * TILE - 90));
		return true;
	}
	if (m == M_BURROWER) {
		const double a = rng.range(0, TAU);
		spawn_mob(m, clampd(me().x + std::cos(a) * 540, 90, world.w * TILE - 90), clampd(me().y + std::sin(a) * 540, 90, world.h * TILE - 90));
		return true;
	}
	if (m == M_RAILGUARD) {
		const double x = me().x > (track_from + track_to) / 2 ? track_from + 70 : track_to - 70;
		spawn_mob(m, x, track_y);
		emit(EV_GATE, x, track_y, 0, 1, 0, -1);
		return true;
	}
	if (m == M_STOWAWAY && g.when == WHEN_WRECK && ev == RE_CRASH && ev_stage >= ST_GOING && !ev_line.empty()) {
		for (size_t k = 0; k < g.ids.size(); k++) { const double a = rng.range(0, TAU); spawn_mob(m, ev_line[1].x + std::cos(a) * 120, ev_line[1].y + std::sin(a) * 120); }
		return true;
	}
	return false;
}

// ---------- nobody gets locked in ----------
inline void Survival::clear_out(const std::vector<int> &tiles, double dmg) {
	std::vector<char> in(world.tiles.size(), 0);
	for (int i : tiles) in[size_t(i)] = 1;
	if (dmg > 0) for (Unit &t : tanks) {
		if (!t.alive || t.ghost || t.flying || t.decor) continue;
		bool near = false;
		for (int i : tiles) { const double x = clampd(t.x, i % world.w * TILE, (i % world.w + 1) * TILE), y = clampd(t.y, i / world.w * TILE, (i / world.w + 1) * TILE); near = near || dist2(x, y, t.x, t.y) < t.r() * t.r(); }
		if (near) hurt_event(t, hurt(t, dmg, -1, K_EVENT), -1, t.x, t.y + 1, K_EVENT);
	}
	FlowField home(false);
	home.build(world, depot_yard.x, depot_yard.y, {});
	std::vector<char> grows(world.tiles.size(), 0); // crates and trees come back: nothing may lie there
	for (const Prop &p : world.props) grows[size_t(world.index_at(p.x, p.y))] = 1;
	auto open = [&](int i) { return world.walkable(i) && !grows[size_t(i)] && world.tiles[size_t(i)] != TELE && home.reaches(world, i % world.w * TILE + 32, i / world.w * TILE + 32); };
	auto closest = [&](double x, double y) {
		int best = -1; double bd = 1e18;
		for (int i = 0; i < int(world.tiles.size()); i++) { const double d = dist2(x, y, i % world.w * TILE + 32, i / world.w * TILE + 32); if (d < bd && open(i)) { bd = d; best = i; } }
		return best;
	};
	for (Unit &t : tanks) {
		if (!t.alive || t.ghost || t.flying || t.decor || home.reaches(world, t.x, t.y) || t.r() > 40) continue;
		const int i = closest(t.x, t.y);
		if (i >= 0) { t.x = i % world.w * TILE + 32; t.y = i / world.w * TILE + 32; t.vx = t.vy = 0; }
	}
	for (Cache &c : caches) if (c.kind != CA_NORMAL ? !open(world.index_at(c.x, c.y)) : !home.reaches(world, c.x, c.y)) { const int i = closest(c.x, c.y); if (i >= 0) { c.x = i % world.w * TILE + 32; c.y = i / world.w * TILE + 32; } }
	for (Cell &c : cells) if (!c.taken && !home.reaches(world, c.x, c.y)) { const int i = closest(c.x, c.y); if (i >= 0) { c.x = i % world.w * TILE + 32; c.y = i / world.w * TILE + 32; } }
	for (Item &c : items) if (!home.reaches(world, c.x, c.y)) { const int i = closest(c.x, c.y); if (i >= 0) { c.x = i % world.w * TILE + 32; c.y = i / world.w * TILE + 32; } }
	flow_t_ = 0;
}
inline void Survival::rebuild_avoid() {
	std::fill(avoid_.begin(), avoid_.end(), 0.0f);
	auto add = [&](double x, double y, double r, float cost) {
		for (int j = int((y - r) / TILE); j <= int((y + r) / TILE); j++) for (int i = int((x - r) / TILE); i <= int((x + r) / TILE); i++)
			if (i >= 0 && j >= 0 && i < world.w && j < world.h && dist(i * TILE + 32, j * TILE + 32, x, y) < r) avoid_[size_t(j * world.w + i)] += cost;
	};
	for (const Fire &f : fires) add(f.x, f.y, f.r + 30, 4);
	if (ev == RE_TORNADO && ev_stage == ST_GOING) for (double s : { 0.0, 2.0, 4.0 }) { const Pt p = tornado_at(ev_t + s); add(p.x, p.y, 190, 5); }
	if (flood > 0.3) for (const Pool &p : pools) add(p.x, p.y, (p.rx + p.ry) / 2 * flood, 0.6f);
}
inline void Survival::ground_effects(Unit &t) {
	if (rain > 0) t.grip = 1 - (1 - S.ev[RE_STORM]["grip"].n(0.55)) * rain;
	if (flood > 0.05) for (const Pool &p : pools) {
		const double k = std::sqrt(flood), dx = (t.x - p.x) / (p.rx * k), dy = (t.y - p.y) / (p.ry * k);
		if (dx * dx + dy * dy < 1) { t.road_k = 1 - S.ev[RE_STORM]["flood_slow"].n(0.3); break; }
	}
}

// ---------- what an event leaves behind ----------
inline void Survival::put_prize(int which, double x, double y) {
	Cache c{ x, y };
	c.kind = CA_PRIZE; c.which = which; c.on = true; c.back = 1e9; c.fall = 0;
	caches.push_back(c);
	clear_out({}, 0); // moves it somewhere you can reach
	emit(EV_LANDED, caches.back().x, caches.back().y, 1);
}
inline void Survival::give_prize(int which, double x, double y) {
	const int p = which == RE_STORM ? PR_ROD : which == RE_TORNADO ? PR_TURBINE : which == RE_FOG ? PR_THERMAL : which == RE_SINKHOLE ? PR_DRILL : -1;
	if (p < 0 || proto[p]) { // the second time there is nothing new of that kind: something rare instead
 open_draft(DT_CARGO, 2, 0.3); emit(EV_RUN_PRIZE, x, y, which, -1); return; }
	proto[p] = true;
	if (p == PR_ROD) rod_ready = true;
	recalc(false);
	emit(EV_RUN_PRIZE, x, y, which, p);
}

// ---------- the clock of an event ----------
inline void Survival::update_event(double dt) {
	auto slide = [dt](double &v, double to, double per_second) { v += clampd(to - v, -per_second * dt, per_second * dt); };
	const bool going = ev_stage == ST_GOING;
	slide(rain, ev == RE_STORM && (going || ev_t < S.ev[RE_STORM]["rain_time"].n(8)) ? 1 : 0, 1 / S.ev[RE_STORM]["rain_time"].n(8));
	slide(flood, ev == RE_STORM && going ? 1 : 0, ev == RE_STORM ? 1 / S.ev[RE_STORM]["flood_time"].n(45) : 1 / 30.0);
	slide(fog, ev == RE_FOG && going ? 1 : 0, 1 / S.ev[RE_FOG]["time"].n(10));
	slide(wind, ev == RE_TORNADO && (going || (ev_stage == ST_ALARM && ev_t < 6)) ? 1 : 0, 0.35);
	quake = std::max(0.0, quake - dt * 0.8);
	if ((avoid_t_ -= dt) <= 0) { avoid_t_ = 0.32; rebuild_avoid(); }
	for (const Fire &f : fires) for (Unit &t : tanks) if (t.alive && !t.ghost && !t.flying && !t.decor && !(t.def->boss && f.life < 1e8) && dist2(t.x, t.y, f.x, f.y) < (f.r + t.r() * 0.4) * (f.r + t.r() * 0.4)) { hurt(t, S.ev[RE_CRASH]["fire_dps"].n(11) * dt, -1, K_BURN); if (!t.alive) break; }
	for (Fire &f : fires) f.life -= dt;
	fires.erase(std::remove_if(fires.begin(), fires.end(), [](const Fire &f) { return f.life <= 0; }), fires.end());
	if (state != PLAYING || ev < 0) return;
	if (ev_stage == ST_ALARM) {
		if (ev == RE_SINKHOLE) {
			const Json &q = S.ev[RE_SINKHOLE]["quakes"];
			if (quakes_ < int(q.size()) && ev_t <= q[quakes_].n()) { quakes_++; quake = 0.4 + quakes_ * 0.2; emit(EV_QUAKE, ev_line[0].x, ev_line[0].y, quake); }
		}
		if (ev == RE_TRAIN) run_train(dt);
		if ((ev_t -= dt) > 0) return;
		ev_t = 0; ev_stage = ST_GOING; ev_seen |= 1 << ev;
		emit(EV_RUN_GO, ev_line.empty() ? 0 : ev_line[0].x, ev_line.empty() ? 0 : ev_line[0].y, ev, 0, 0, ev_spot);
		event_goes();
		return;
	}
	ev_t += dt;
	if (ev == RE_STORM && ev_stage == ST_GOING) run_storm(dt);
	else if (ev == RE_CRASH && ev_stage == ST_GOING && plane_front_ >= 0) {
		// the plane ploughs through the wood, tile by tile
		const Json &q = S.ev[RE_CRASH];
		const double L = length_of(ev_line), k = clampd(ev_t / q["slide_time"].n(1.7), 0, 1), s = L * (1 - (1 - k) * (1 - k)), wide = q["width"].n(1.25) * TILE;
		const double ca = (ev_line[1].x - ev_line[0].x) / L, sa = (ev_line[1].y - ev_line[0].y) / L;
		std::vector<int> gone;
		for (int i = 0; i < int(world.tiles.size()); i++) {
			const double px = i % world.w * TILE + 32 - ev_line[0].x, py = i / world.w * TILE + 32 - ev_line[0].y, at = px * ca + py * sa;
			if (at < 0 || at > s || std::fabs(-px * sa + py * ca) >= wide || i % world.w < 2 || i / world.w < 2 || i % world.w > world.w - 3 || i / world.w > world.h - 3) continue;
			const int p = world.prop_at[size_t(i)];
			if (p >= 0) { if (world.props[size_t(p)].type == TREE) fell_tree(p); else damage_prop(p, 1e4, -1); }
			if (world.tiles[size_t(i)] == WALL || world.tiles[size_t(i)] == BRICK) gone.push_back(i);
		}
		if (!gone.empty()) { world.set_tiles(gone, FLOOR); for (int i : gone) emit(EV_WALL_GONE, i % world.w * TILE + 32, i / world.w * TILE + 32, i % world.w, i / world.w); }
		for (Unit &t : tanks) {
			if (!t.alive || t.ghost || t.flying || plane_hit_[size_t(t.id)]) continue;
			const double px = t.x - ev_line[0].x, py = t.y - ev_line[0].y, at = px * ca + py * sa, off = -px * sa + py * ca;
			if (at < plane_front_ - 120 || at > s + 40 || std::fabs(off) > wide * 0.9 + t.r() * 0.5) continue;
			plane_hit_.set(size_t(t.id));
			hurt_event(t, hurt(t, q["dmg"].n(60), -1, K_EVENT), -1, t.x - ca * 50, t.y - sa * 50, K_EVENT);
			const double side = off < 0 ? -1 : 1, push = 460 / std::sqrt(std::max(0.6, t.def->mass));
			t.vx += -sa * side * push + ca * 120; t.vy += ca * side * push + sa * 120; t.slide_t = 0.45;
		}
		plane_front_ = s; tx = ev_line[0].x + ca * s; ty = ev_line[0].y + sa * s;
		if (k >= 1) {
			plane_front_ = -1;
			std::vector<int> hull;
			for (double b = L - 150; b <= L; b += 30) { const int i = world.index_at(ev_line[0].x + ca * b, ev_line[0].y + sa * b); if (world.walkable(i) && std::find(hull.begin(), hull.end(), i) == hull.end()) hull.push_back(i); }
			world.set_tiles(hull, OBJECT);
			wreck_tiles = hull;
			clear_out(hull, 0);
			const int n = q["wake"].i(5);
			for (int i = 0; i < n; i++) { const double b = L * (0.12 + 0.72 * i / std::max(1, n - 1)), o = (i % 2 ? 1 : -1) * wide * 0.72; fires.push_back({ ev_line[0].x + ca * b - sa * o, ev_line[0].y + sa * b + ca * o, q["fire_r"].n(40), double(i), ev_wave + S.event[RE_CRASH].lasts - 1 }); }
			fires.push_back({ ev_line[1].x + ca * 74, ev_line[1].y + sa * 74, q["fire_r"].n(40), 9, ev_wave + S.event[RE_CRASH].lasts - 1 });
			explode(ev_line[1].x, ev_line[1].y, 150, 20, -1, K_EVENT);
			put_prize(RE_CRASH, ev_line[1].x - sa * 130, ev_line[1].y + ca * 130);
		}
	} else if (ev == RE_TORNADO && ev_stage == ST_GOING) run_tornado(dt);
	else if (ev == RE_TRAIN && !train_gone) run_train(dt);
	else if (ev == RE_FOG && ev_stage == ST_GOING) {
		for (Lamp &l : lamps) if (l.off && me().alive && dist(l.x, l.y + 24, me().x, me().y) < S.ev[RE_FOG]["lamp_r"].n(105)) { l.off = false; relight(); emit(EV_LAMP, l.x, l.y); }
	}
	if (ev_cleared_ >= S.event[ev].lasts && !event_busy()) end_event();
}
inline void Survival::event_goes() {
	if (ev == RE_STORM) bolt_t = 2;
	else if (ev == RE_SINKHOLE) {
		const Crack &c = S.cracks[size_t(ev_spot)];
		std::vector<int> pit, rock;
		const double wide = S.ev[RE_SINKHOLE]["width"].n(0.62) * TILE;
		for (int i = 0; i < int(world.tiles.size()); i++) if (world.tiles[size_t(i)] != WALL && world.tiles[size_t(i)] != OBJECT && from_line2(c.line, i % world.w * TILE + 32, i / world.w * TILE + 32) < wide * wide) {
			pit.push_back(i);
			if (world.prop_at[size_t(i)] >= 0) { const int p = world.prop_at[size_t(i)]; world.set_prop_alive(p, false); world.props[size_t(p)].respawn_t = 1e9; emit(EV_PROP_GONE, world.props[size_t(p)].x, world.props[size_t(p)].y, world.props[size_t(p)].type, 0, 0, p); }
		}
		for (int y = c.rubble.y; y < c.rubble.y + c.rubble.h; y++) for (int x = c.rubble.x; x < c.rubble.x + c.rubble.w; x++) if (world.tile(x, y) != WALL) rock.push_back(y * world.w + x);
		for (int i : pit) world.tiles[size_t(i)] = WATER; // cannot be crossed, but shells fly over it
		for (int i : rock) world.tiles[size_t(i)] = OBJECT;
		const Json &t = S.ev[RE_SINKHOLE]["tunnel"];
		const int a = t[0][1].i() * world.w + t[0][0].i(), b = t[1][1].i() * world.w + t[1][0].i();
		for (int i : { a, b }) { world.tiles[size_t(i)] = TELE; if (world.prop_at[size_t(i)] >= 0) world.prop_at[size_t(i)] = -1; }
		world.tele_to[size_t(a)] = b; world.tele_to[size_t(b)] = a;
		world.terrain_changed();
		gates[size_t(c.gate)].closed = true;
		pit_tiles = pit; rock_tiles = rock; tunnel_a = a; tunnel_b = b;
		pit.insert(pit.end(), rock.begin(), rock.end());
		quake = 1.2;
		emit(EV_QUAKE, c.line[0].x, c.line[0].y, 1.2);
		clear_out(pit, S.ev[RE_SINKHOLE]["dmg"].n(40));
	} else if (ev == RE_TRAIN) {
		train_x = track_from - 70; train_v = S.machines[M_ENGINE].move.speed;
	}
}
inline void Survival::event_wave_over() {
	fires.erase(std::remove_if(fires.begin(), fires.end(), [&](const Fire &f) { return f.until <= wave; }), fires.end());
	if (ev >= 0 && ev_stage != ST_ALARM) ev_cleared_ = wave - ev_wave + 1;
	else if (ev >= 0) ev_cleared_ = 1; // it only just started: let it play out
	if (ev < 0) for (const Plan &p : plan) if (p.wave > wave) { if (p.wave - wave <= 3) emit(EV_RUN_HINT, 0, 0, p.which); break; }
}
inline void Survival::end_event() {
	const int was = ev;
	if (was < 0) return;
	const bool finished = ev_stage >= ST_GOING;
	ev = -1; ev_stage = ST_NONE; ev_line.clear(); ev_t = 0;
	if (!finished) return;
	if (was == RE_STORM) put_prize(was, last_bolt_.x > 0 ? last_bolt_.x : me().x + 200, last_bolt_.y > 0 ? last_bolt_.y : me().y);
	else if (was == RE_FOG) {
		const Lamp *best = nullptr;
		double bd = 1e18;
		for (const Lamp &l : lamps) { const double d = dist(l.x, l.y, me().x, me().y); if (!l.bare && d > 260 && d < bd) { bd = d; best = &l; } }
		if (best) put_prize(was, best->x, best->y + 40); else put_prize(was, me().x + 200, me().y);
	} else if (was == RE_SINKHOLE) { const int i = dist2(tunnel_a % world.w * TILE, tunnel_a / world.w * TILE, me().x, me().y) < dist2(tunnel_b % world.w * TILE, tunnel_b / world.w * TILE, me().x, me().y) ? tunnel_a : tunnel_b; put_prize(was, i % world.w * TILE + 32, i / world.w * TILE + 32 + (i / world.w < 20 ? 120 : -120)); }
	if (was != RE_TRAIN) emit(EV_RUN_END, 0, 0, was, 0);
}

// ---------- thunderstorm ----------
inline void Survival::run_storm(double dt) {
	if ((bolt_t -= dt) > 0) return;
	const Json &q = S.ev[RE_STORM];
	bolt_t = rng.range(q["bolt_every"][0].n(5.5), q["bolt_every"][1].n(9));
	std::vector<Pt> tall; // it strikes tall things: lone trees, the mast, the windmill
	for (const Prop &p : world.props) if (p.alive && p.type == TREE && dist(p.x, p.y, me().x, me().y) < 720) tall.push_back({ p.x, p.y });
	for (int k : { POI_MAST, POI_POWER }) if (dist(pois[size_t(k)].gx, pois[size_t(k)].gy, me().x, me().y) < 900) for (int n = 0; n < 2; n++) tall.push_back({ pois[size_t(k)].gx, pois[size_t(k)].gy });
	Pt at;
	if (!tall.empty() && rng.chance(0.8)) at = tall[size_t(rng.below(int(tall.size())))];
	else { const double a = rng.range(0, TAU), d = rng.range(160, 520); at = { clampd(me().x + std::cos(a) * d, 80, world.w * TILE - 80), clampd(me().y + std::sin(a) * d, 80, world.h * TILE - 80) }; }
	const double t = q["bolt_warn"].n(1.5);
	strikes.push_back({ at.x, at.y, q["bolt_r"].n(95), q["bolt_dmg"].n(34), t, t, -1, SL_LIGHTNING, at.x, at.y });
}

// ---------- tornado ----------
inline Pt Survival::tornado_at(double t) const { return along(S.tornado_paths[size_t(ev_spot) % S.tornado_paths.size()], length_of(S.tornado_paths[size_t(ev_spot) % S.tornado_paths.size()]) * clampd(t / tornado_time(), 0, 1)); }
inline void Survival::run_tornado(double dt) {
	const Json &q = S.ev[RE_TORNADO];
	const Pt p = tornado_at(ev_t);
	tx = p.x; ty = p.y;
	const double R = q["pull_r"].n(320), pull = q["pull"].n(620), core = q["core_r"].n(74), tear = q["tear_r"].n(100);
	for (Unit &t : tanks) {
		if (!t.alive || t.ghost || t.flying || t.decor) continue;
		const double d = dist(t.x, t.y, tx, ty);
		if (d > R) continue;
		const double f = (1 - d / R) * pull / std::sqrt(std::max(0.7, t.def->mass)) * dt, dd = std::max(8.0, d), ux = (tx - t.x) / dd, uy = (ty - t.y) / dd;
		t.vx += (ux - uy * 0.7) * f; t.vy += (uy + ux * 0.7) * f;
	}
	if ((core_t_ -= dt) <= 0) {
		core_t_ = 0.5;
		for (Unit &t : tanks) if (t.alive && !t.ghost && !t.flying && !t.decor && dist(t.x, t.y, tx, ty) < core + t.r()) hurt_event(t, hurt(t, q["dps"].n(15) * 0.5, -1, K_EVENT), -1, tx, ty, K_EVENT);
	}
	for (Bullet &b : bullets) { const double d = dist(b.x, b.y, tx, ty); if (d < R && d > 8) { const double f = (1 - d / R) * 1500 * dt; b.vx += (tx - b.x) / d * f; b.vy += (ty - b.y) / d * f; } }
	for (size_t i = 0; i < world.props.size(); i++) {
		Prop &o = world.props[i];
		if (!o.alive || dist(o.x, o.y, tx, ty) > tear) continue;
		if (o.type == TREE) { fell_tree(int(i)); continue; }
		// crates and barrels fly a few tiles and stay whole
		for (int k = 0; k < 30; k++) {
			const double a = rng.range(0, TAU), d = rng.range(150, 420), x = tx + std::cos(a) * d, y = ty + std::sin(a) * d;
			const int n = world.index_at(x, y);
			if (n % world.w < 2 || n / world.w < 2 || n % world.w > world.w - 3 || n / world.w > world.h - 3 || !world.walkable(n) || world.tiles[size_t(n)] == TELE) continue;
			bool busy = false;
			for (const Unit &t : tanks) busy = busy || (t.alive && dist(t.x, t.y, x, y) < 110);
			for (const Cache &c : caches) busy = busy || dist(c.x, c.y, x, y) < 90;
			for (const Cell &c : cells) busy = busy || dist(c.x, c.y, x, y) < 100;
			for (const Landmark &q : pois) busy = busy || dist(q.x, q.y, x, y) < 130;
			for (int j = -1; j <= 1; j++) for (int e = -1; e <= 1; e++) busy = busy || !world.walkable(n + j * world.w + e); // never where it could close a way
			if (busy) continue;
			world.prop_at[size_t(world.index_at(o.x, o.y))] = -1;
			o.x = n % world.w * TILE + 32; o.y = n / world.w * TILE + 32; o.fuse = 0;
			world.set_prop_alive(int(i), true);
			emit(EV_PROP_MOVED, o.x, o.y, tx, ty, 0, int(i));
			break;
		}
	}
	for (int y = int((ty - tear) / TILE); y <= int((ty + tear) / TILE); y++) for (int x = int((tx - tear) / TILE); x <= int((tx + tear) / TILE); x++) if (world.tile(x, y) == BRICK && dist(x * TILE + 32, y * TILE + 32, tx, ty) < tear) hit_brick(x, y, 1e4);
	for (size_t k = 0; k < S.roofs.size(); k++) {
		const Roof &r = S.roofs[k];
		if (roofs_open >> k & 1 || dist(r.tx * TILE + 80, r.ty * TILE + 80, tx, ty) > tear + 130) continue;
		roofs_open |= 1 << k;
		Cache c{ r.cache.x, r.cache.y };
		c.kind = CA_HIDDEN; c.on = true; c.back = 1e9;
		caches.push_back(c);
		emit(EV_ROOF, r.tx * TILE + 80, r.ty * TILE + 80, double(k));
	}
	if (ev_t < tornado_time()) return;
	ev_stage = ST_AFTER;
	put_prize(RE_TORNADO, tx, ty);
	emit(EV_RUN_END, tx, ty, RE_TORNADO, 0);
}

// ---------- supply train ----------
inline void Survival::build_track() { // the old railway is always there, only the train is an event
	const Json &q = S.ev[RE_TRAIN];
	track_row = q["row"].i(16); track_from = q["from"].n() * TILE; track_to = (q["to"].n() + 1) * TILE; track_y = track_row * TILE + 32;
	bridge_x0 = -1;
	for (int x = q["from"].i(); x <= q["to"].i(); x++) for (int y = track_row - 1; y <= track_row; y++) {
		const int i = y * world.w + x;
		if (y == track_row && world.prop_at[size_t(i)] >= 0) { const int p = world.prop_at[size_t(i)]; world.props[size_t(p)].alive = false; world.props[size_t(p)].respawn_t = 1e9; world.prop_at[size_t(i)] = -1; }
		if (world.tiles[size_t(i)] != WATER) continue;
		world.tiles[size_t(i)] = FLOOR; // the railway bridge: two tiles wide, so it can be driven over
		if (bridge_x0 < 0) bridge_x0 = x;
		bridge_x1 = std::max(bridge_x1, x);
	}
	world.terrain_changed();
}
inline void Survival::run_train(double dt) {
	const Json &q = S.ev[RE_TRAIN];
	const double lx = q["lever"][0].n() * TILE, ly = q["lever"][1].n() * TILE, space = q["space"].n(128);
	if (lever < 1 && !train_stopped && train_x < lx) {
		if (me().alive && dist(me().x, me().y, lx, ly) < q["lever_r"].n(92)) { lever = std::min(1.0, lever + dt / q["lever_time"].n(3.5)); if (lever >= 1) emit(EV_LAMP, lx, ly, 1); }
		else lever = std::max(0.0, lever - dt * 0.25);
	}
	if (ev_stage == ST_ALARM) return;
	if (train_stopped) { // brakes until every car stands exactly on two tiles
		if (!cars.empty()) return;
		train_v = std::max(60.0, train_v - 90 * dt);
		train_x = std::min(train_x + train_v * dt, train_stop_);
	} else train_x += train_v * dt;
	auto show = [&](int &slot, int m, double x) {
		const bool in = x > track_from - 30 && x < track_to + 10;
		if (slot < 0 && in && !train_stopped) {
			slot = free_slot(m);
			if (slot < 0) return;
			Unit &t = tanks[size_t(slot)];
			t = make_machine(m, slot);
			t.decor = m == M_WAGON; t.flying = false;
			if (m == M_ENGINE) t.max_hp = t.def->hp * (1 + 0.085 * (std::max(1, wave) - 1)) * D.hp;
			minds[size_t(slot)] = Mind();
			place(t, x, track_y, 0, true);
			t.spawn_prot = 0;
		} else if (slot >= 0 && !in) { tanks[size_t(slot)].alive = false; died_[size_t(slot)] = time; slot = -1; return; }
		if (slot < 0 || !tanks[size_t(slot)].alive) return;
		Unit &t = tanks[size_t(slot)];
		t.x = x; t.y = track_y; t.vx = train_v; t.vy = 0; t.angle = 0;
	};
	if (!(train_stopped && engine < 0)) show(engine, M_ENGINE, train_x);
	for (int k = 0; k < 3; k++) show(wagons[k], M_WAGON, train_x - (k + 1) * space);
	for (Unit &t : tanks) { // it does not stop for anybody
		if (!t.alive || t.ghost || t.flying || t.decor || t.id == engine) continue;
		if (std::fabs(t.y - track_y) > 28 + t.r()) continue;
		for (int k = 0; k <= 3; k++) {
			const double x = train_x - k * space;
			if (x < track_from - 30 || x > track_to + 10 || std::fabs(t.x - x) > 60 + t.r()) continue;
			const double side = t.y < track_y ? -1 : 1;
			t.vy = side * 330; t.slide_t = 0.3; t.y += side * 90 * dt;
			if (t.contact_t <= 0) { t.contact_t = q["hit_every"].n(1.2); hurt_event(t, hurt(t, q["hit"].n(45), -1, K_EVENT), -1, x, track_y, K_EVENT); }
			break;
		}
	}
	if (!train_stopped && lever >= 1 && train_x >= lx) { stop_train(false); return; }
	if (train_stopped && train_x >= train_stop_) { // it has come to rest: the wagons are walls and a shop now
		std::vector<int> list;
		for (int k = 0; k <= 3; k++) {
			const int left = int(std::round((train_x - k * space) / TILE)) - 1;
			if (left < q["from"].i() || left + 1 > q["to"].i()) continue;
			cars.push_back(left + (k ? 0 : 1000));
			list.push_back(track_row * world.w + left); list.push_back(track_row * world.w + left + 1);
		}
		for (int *w : { &engine, &wagons[0], &wagons[1], &wagons[2] }) if (*w >= 0) { tanks[size_t(*w)].alive = false; died_[size_t(*w)] = time; *w = -1; }
		world.set_tiles(list, OBJECT);
		clear_out(list, 0);
		wagon_shop = true; wagon_sold = 0; ev_stage = ST_AFTER;
		drop_metal(train_x, track_y, S.machines[M_ENGINE].scrap * D.scrap, 40);
		emit(EV_RUN_END, train_x, track_y, RE_TRAIN, 1);
		return;
	}
	if (!train_stopped && train_x - 3 * space > track_to) {
		train_gone = true; ev_stage = ST_AFTER; bigger = q["bigger"].n(0.35);
		emit(EV_RUN_END, track_to, track_y, RE_TRAIN, 2);
	}
}
inline void Survival::stop_train(bool shot) {
	if (train_stopped || ev != RE_TRAIN) return;
	train_stopped = true;
	train_stop_ = std::ceil((train_x + 40) / TILE) * TILE;
	if (engine >= 0) { if (tanks[size_t(engine)].alive) { tanks[size_t(engine)].alive = false; died_[size_t(engine)] = time; } engine = -1; }
	explode(train_x, track_y, 120, 30, -1, K_EVENT);
	(void)shot;
}
} // namespace tt
