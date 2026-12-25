// The one source of chance in the core. Same seed, same inputs = same match.
// Never call it twice inside one function call's arguments: compilers may evaluate those in any order.
#pragma once
#include <cstdint>

namespace tt {
struct Rng {
	uint32_t s = 1;
	double next() { // mulberry32, the generator the web version uses for its maps
		s += 0x6D2B79F5u;
		uint32_t t = (s ^ (s >> 15)) * (1u | s);
		t = (t + (t ^ (t >> 7)) * (61u | t)) ^ t;
		return double(t ^ (t >> 14)) / 4294967296.0;
	}
	double range(double a, double b) { return a + next() * (b - a); }
	int below(int n) { return int(next() * n); }
	bool chance(double p) { return next() < p; }
};
} // namespace tt
