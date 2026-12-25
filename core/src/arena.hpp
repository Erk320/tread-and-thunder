// Free for all and team deathmatch: the plain battle plus the things on the map that can be used.
#pragma once
#include "features.hpp"

namespace tt {
class Arena : public Battle {
public:
	Features features{ *this };
	using Battle::Battle;
	bool uses_objects(const Bot &b) const override { return cfg.difficulty != 0 || b.skill.bank > 0; } // only the easiest bots leave them alone
	bool object_shot(const Bot &b, Point &out) const override { return features.shot_for(b, out); }
	void mode_goals(Bot &b, std::vector<Goal> &out, int) override { features.goals(b, out); }

protected:
	std::string prepare(const Json &map) override { return features.load(map); }
	void hit_object(int tx, int ty, double dmg, int by) override { features.shot(tx, ty, dmg, by); }
	void blast_object(double x, double y, double r, double dmg, int by) override { features.blast(x, y, r, dmg, by); }
	void heavy_hit(double x, double y, double dmg, int by) override { features.blast(x, y, 40, dmg, by); }
	void after_kill(Unit &v) override { features.blast(v.x, v.y, 60, 30, v.killed_by); } // a tank that blows up lights oil and cracks thin ice
	void think_extra(double dt) override { if (state != COUNTDOWN) features.update(dt); }
};
} // namespace tt
