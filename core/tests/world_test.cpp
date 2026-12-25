// Drives the same course as the web version on every map and compares positions.
//   g++ -std=c++17 -O2 -Isrc tests/world_test.cpp -o world_test && ./world_test tests/drive_key.txt
#include "world.hpp"
#include <cstdio>
#include <fstream>
#include <iostream>
#include <string>
int main(int argc, char **argv) {
	std::ifstream f(argc > 1 ? argv[1] : "tests/drive_key.txt");
	if (!f) { std::puts("no answer key: run  node tools/record-drive.js  in web-version"); return 2; }
	tt::World w; std::string word, map; int fails = 0, runs = 0; double worst = 0, worst_ray = 0;
	while (f >> word && word != "end") {
		int n;
		if (word == "map") { int a, b; std::string t; f >> map >> a >> b >> t; for (char &c : t) c -= '0'; w.load(a, b, reinterpret_cast<const uint8_t *>(t.data())); }
		else if (word == "props") { f >> n; for (int x, y, k; n-- && f >> x >> y >> k;) w.add_prop(x, y, k); }
		else if (word == "tele") { f >> n; for (int a, b; n-- && f >> a >> b;) w.tele_to[a] = b; }
		else if (word == "boost") { f >> n; for (int a; n-- && f >> a;) f >> w.boost_dir[a]; }
		else if (word == "drive") {
			tt::Tank t; f >> t.x >> t.y >> t.cls.speed >> t.cls.accel >> t.cls.turn >> t.cls.radius >> n; t.angle = t.turret = 0.3; double off = 0;
			for (int i = 0; i < 3600; i++) {
				const double s = i / 60.0, a = std::sin(s * 0.37) * 3.1 + std::floor(s / 5) * 1.7, on = i % 700 > 660 ? 0 : 1;
				t.input = { std::cos(a) * on, std::sin(a) * on, s }; w.drive(t, 1 / 60.0);
				if (i % 300 == 299) { double x, y, an; f >> x >> y >> an; off = std::max({ off, std::hypot(t.x - x, t.y - y), std::fabs(tt::ang_diff(t.angle, an)) }); }
			}
			runs++; worst = std::max(worst, off); if (off > 0.01) { fails++; std::printf("FAIL %s: %.3f units off\n", map.c_str(), off); }
		} else if (word == "rays") for (int i = 0; i < 40; i++) {
			const double W = w.w * tt::TILE, H = w.h * tt::TILE; auto p = [&](double k, double size) { return size * (0.1 + 0.8 * std::fmod(i * k, 1.0)); }; double want; f >> want;
			const double d = std::fabs(w.raycast(p(0.37, W), p(0.61, H), p(0.83, W), p(0.29, H)).t - want); worst_ray = std::max(worst_ray, d); if (d > 1e-6) { fails++; std::printf("FAIL %s: ray %d off by %g\n", map.c_str(), i, d); }
		}
	}
	std::printf("%d one-minute drives, largest difference %.6f units, rays %.9f, %d failures\n", runs, worst, worst_ray, fails);
	return fails || !runs;
}
