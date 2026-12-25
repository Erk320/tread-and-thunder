// The thin layer between Godot and the battle core. Keep rules out of this file.
#include "world.hpp"
#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/godot.hpp>
#include <godot_cpp/variant/packed_byte_array.hpp>
#include <godot_cpp/variant/packed_float32_array.hpp>
#include <godot_cpp/variant/vector2.hpp>
using namespace godot;

class BattleCore : public RefCounted {
	GDCLASS(BattleCore, RefCounted)
	tt::World world;
	std::vector<tt::Tank> tanks;

protected:
	static void _bind_methods() {
		ClassDB::bind_method(D_METHOD("load_map", "w", "h", "tiles"), &BattleCore::load_map);
		ClassDB::bind_method(D_METHOD("add_prop", "tx", "ty", "type"), &BattleCore::add_prop);
		ClassDB::bind_method(D_METHOD("set_teleporter", "from", "to"), &BattleCore::set_teleporter);
		ClassDB::bind_method(D_METHOD("set_boost", "tile", "angle"), &BattleCore::set_boost);
		ClassDB::bind_method(D_METHOD("add_tank", "pos", "angle", "speed", "accel", "turn", "radius", "half_width"), &BattleCore::add_tank);
		ClassDB::bind_method(D_METHOD("set_input", "tank", "move", "aim"), &BattleCore::set_input);
		ClassDB::bind_method(D_METHOD("step", "dt"), &BattleCore::step);
		ClassDB::bind_method(D_METHOD("get_state"), &BattleCore::get_state);
		ClassDB::bind_method(D_METHOD("ray", "from", "to"), &BattleCore::ray);
	}

public:
	void load_map(int w, int h, const PackedByteArray &tiles) {
		tanks.clear();
		ERR_FAIL_COND(tiles.size() != w * h);
		world.load(w, h, tiles.ptr());
	}
	int add_prop(int tx, int ty, int type) { return world.add_prop(tx, ty, type); }
	void set_teleporter(int from, int to) { world.tele_to[from] = to; }
	void set_boost(int tile, double angle) { world.boost_dir[tile] = angle; }
	int add_tank(Vector2 pos, double angle, double speed, double accel, double turn, double radius, double half_width) {
		tt::Tank t;
		t.cls = { speed, accel, turn, radius };
		t.x = pos.x; t.y = pos.y; t.angle = t.turret = t.input.aim = angle; t.half_w = half_width;
		tanks.push_back(t);
		return int(tanks.size()) - 1;
	}
	void set_input(int tank, Vector2 move, double aim) { ERR_FAIL_INDEX(tank, int(tanks.size())); tanks[tank].input = { move.x, move.y, aim }; }
	void step(double dt) { for (tt::Tank &t : tanks) world.drive(t, dt); }
	// six numbers per tank: x, y, hull angle, turret angle, left tread, right tread. One call per frame, however many tanks.
	PackedFloat32Array get_state() const {
		PackedFloat32Array out;
		out.resize(int64_t(tanks.size()) * 6);
		float *p = out.ptrw();
		for (const tt::Tank &t : tanks) for (double v : { t.x, t.y, t.angle, t.turret, t.tread_l, t.tread_r }) *p++ = float(v);
		return out;
	}
	// how far a shot gets: 1 = reaches the target
	double ray(Vector2 a, Vector2 b) const { return world.raycast(a.x, a.y, b.x, b.y).t; }
};

static void init_module(ModuleInitializationLevel l) { if (l == MODULE_INITIALIZATION_LEVEL_SCENE) GDREGISTER_CLASS(BattleCore); }
static void exit_module(ModuleInitializationLevel) {}
extern "C" GDExtensionBool GDE_EXPORT core_init(GDExtensionInterfaceGetProcAddress p, const GDExtensionClassLibraryPtr l, GDExtensionInitialization *r) {
	GDExtensionBinding::InitObject o(p, l, r);
	o.register_initializer(init_module);
	o.register_terminator(exit_module);
	o.set_minimum_library_initialization_level(MODULE_INITIALIZATION_LEVEL_SCENE);
	return o.init();
}
