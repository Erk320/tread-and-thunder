// Shared by the tests and the match runner: reads the game's own number and map files.
#pragma once
#include "arena.hpp"
#include "frontline.hpp"
#include "survival.hpp"
#include <cstdio>
#include <fstream>
#include <sstream>

inline std::string slurp(const std::string &path) {
	std::ifstream f(path, std::ios::binary);
	std::stringstream s;
	s << f.rdbuf();
	return s.str();
}
struct Files {
	std::string dir;
	tt::Data data;
	tt::Json themes;
	bool load(const std::string &d) {
		dir = d;
		themes = tt::Json::parse(slurp(dir + "/themes.json"));
		std::string err = data.load(slurp(dir + "/tanks.json"), slurp(dir + "/items.json"), slurp(dir + "/bots.json"), slurp(dir + "/art.json"));
		if (err.empty()) err = data.load_arena(slurp(dir + "/arena.json"));
		if (err.empty()) err = data.load_front(slurp(dir + "/frontline.json"));
		if (err.empty()) err = data.load_events(slurp(dir + "/events.json"));
		if (err.empty()) err = data.load_survival(slurp(dir + "/survival.json"), slurp(dir + "/runs.json"), slurp(dir + "/items.json"), slurp(dir + "/art.json"));
		if (!err.empty()) std::printf("cannot read %s: %s\n", dir.c_str(), err.c_str());
		return err.empty();
	}
	tt::Json map(const std::string &id) const { return tt::Json::parse(slurp(dir + "/maps/" + id + ".json")); }
	bool night(const tt::Json &map) const { return themes[map["theme"].str.c_str()]["night"].n() > 0; }
};
inline const char *const FFA_MAPS[] = { "dunes", "frost", "foundry", "monsoon", "switchyard", "breakwater", "glasshouse" };
