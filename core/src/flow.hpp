// One shared path map for the whole horde: how far is every tile from the player?
// Machines just roll downhill, so fifty of them cost no more than one.
// The big map is for bosses. They are almost two tiles wide, so its places are not tiles but blocks of 2 x 2 free tiles.
#pragma once
#include "world.hpp"

namespace tt {
struct Pt2 { double x = 0, y = 0; };
class FlowField {
public:
	explicit FlowField(bool big) : big_(big), mid_(big ? 64 : 32) {}
	// extra = added cost per tile (fires, pits), may be empty
	void build(const World &w, double x, double y, const std::vector<float> &extra) {
		const size_t n = w.tiles.size();
		if (ver_ != w.version || ok_.size() != n) prepare(w);
		d_.assign(n, FAR);
		heap_.clear();
		const int c0 = place(w, x, y), cx = c0 % w.w, cy = c0 / w.w;
		for (int r = 0; r <= (big_ ? 5 : 3) && (big_ || heap_.empty()); r++) for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++) {
			const int X = cx + i, Y = cy + j;
			if (X < 0 || Y < 0 || X >= w.w || Y >= w.h) continue;
			const int q = Y * w.w + X;
			// a boss cannot follow into a narrow corner: then as near as possible is good enough
			if (ok_[size_t(q)] && d_[size_t(q)] >= FAR) push(q, float(std::hypot(i, j)) * (big_ ? 4 : 1));
		}
		while (!heap_.empty()) {
			std::pop_heap(heap_.begin(), heap_.end(), later);
			const std::pair<float, int> top = heap_.back();
			heap_.pop_back();
			const int c = top.second, x0 = c % w.w, y0 = c / w.w;
			if (top.first > d_[size_t(c)]) continue;
			for (int k = 0; k < 8; k++) {
				const int X = x0 + DX[k], Y = y0 + DY[k];
				if (X < 0 || Y < 0 || X >= w.w || Y >= w.h) continue;
				const int q = Y * w.w + X;
				if (!ok_[size_t(q)] || (k > 3 && (!ok_[size_t(y0 * w.w + X)] || !ok_[size_t(Y * w.w + x0)]))) continue;
				const float nd = top.first + float((k > 3 ? 1.414 : 1) + (big_ ? 0 : w.extra_cost[size_t(q)] * 0.7) + (extra.empty() ? 0 : extra[size_t(q)]));
				if (nd < d_[size_t(q)]) push(q, nd);
			}
		}
	}
	bool ready() const { return !d_.empty(); }
	bool reaches(const World &w, double x, double y) const { return !d_.empty() && d_[size_t(place(w, x, y))] < FAR; }
	double at(const World &w, double x, double y) const { return d_.empty() ? FAR : d_[size_t(place(w, x, y))]; }
	// the direction downhill, looking two tiles ahead; wide machines look one ahead, so they do not cut corners
	Pt2 dir(const World &w, double x, double y, int look = 2) const {
		if (d_.empty()) return {};
		int i = place(w, x, y);
		double bx = 0, by = 0;
		for (int step = 0; step < look; step++) {
			const int x0 = i % w.w, y0 = i / w.w;
			float b = d_[size_t(i)]; int bi = -1;
			for (int k = 0; k < 8; k++) {
				const int X = x0 + DX[k], Y = y0 + DY[k];
				if (X < 0 || Y < 0 || X >= w.w || Y >= w.h) continue;
				const int q = Y * w.w + X;
				if (d_[size_t(q)] >= b || (k > 3 && (!ok_[size_t(y0 * w.w + X)] || !ok_[size_t(Y * w.w + x0)]))) continue;
				b = d_[size_t(q)]; bi = q;
			}
			if (bi < 0) break;
			const double tx = (bi % w.w) * TILE + mid_ - x, ty = (bi / w.w) * TILE + mid_ - y, l = std::max(1e-6, std::hypot(tx, ty)), k = step ? 0.6 : 1;
			bx += tx / l * k; by += ty / l * k; i = bi;
		}
		const double l = std::hypot(bx, by);
		return l > 0.01 ? Pt2{ bx / l, by / l } : Pt2{};
	}
	// the way to the nearest place of this map, for a boss that was pushed into a corner
	Pt2 way_in(const World &w, double x, double y) const {
		double b = 1e18; Pt2 v;
		const int c = place(w, x, y), cx = c % w.w, cy = c / w.w;
		for (int Y = std::max(0, cy - 4); Y <= std::min(w.h - 1, cy + 4); Y++) for (int X = std::max(0, cx - 4); X <= std::min(w.w - 1, cx + 4); X++) {
			const double dx = X * TILE + mid_ - x, dy = Y * TILE + mid_ - y, d = dx * dx + dy * dy;
			if (!d_.empty() && d_[size_t(Y * w.w + X)] < FAR && d < b) { b = d; const double l = std::max(1.0, std::sqrt(d)); v = { dx / l, dy / l }; }
		}
		return v;
	}

private:
	static constexpr float FAR = 1e9f;
	static constexpr int DX[8] = { 1, -1, 0, 0, 1, 1, -1, -1 }, DY[8] = { 0, 0, 1, -1, 1, -1, 1, -1 };
	static bool later(const std::pair<float, int> &a, const std::pair<float, int> &b) { return a.first > b.first || (a.first == b.first && a.second > b.second); }
	int place(const World &w, double x, double y) const { return w.index_at(x - mid_ + 32, y - mid_ + 32); }
	void push(int q, float d) { d_[size_t(q)] = d; heap_.push_back({ d, q }); std::push_heap(heap_.begin(), heap_.end(), later); }
	void prepare(const World &w) { // bosses drive through trees and planks, but not through rock and water
		ver_ = w.version;
		ok_.assign(w.tiles.size(), 0);
		auto free = [&](int x, int y) { const uint8_t t = w.tile(x, y); return t != WALL && t != WATER && t != OBJECT && t != TELE; };
		for (int y = 0; y < w.h; y++) for (int x = 0; x < w.w; x++) {
			const int i = y * w.w + x;
			ok_[size_t(i)] = big_ ? free(x, y) && free(x + 1, y) && free(x, y + 1) && free(x + 1, y + 1) : w.tiles[size_t(i)] != TELE && w.walkable(i);
		}
	}
	bool big_;
	double mid_;
	int ver_ = -1;
	std::vector<float> d_;
	std::vector<char> ok_;
	std::vector<std::pair<float, int>> heap_;
};
} // namespace tt
