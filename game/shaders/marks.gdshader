// Marks on the ground: tread tracks, scorch, small pits, rubble and empty shells. They fade after a while.
shader_type canvas_item;
uniform sampler2D sheet : filter_linear, repeat_disable;
uniform float now = 0.0;
varying flat vec4 info; // kind, length in world units or variant, time of birth, seconds it lasts
varying flat vec4 tint;

void vertex() {
	info = INSTANCE_CUSTOM;
	tint = COLOR;
}
void fragment() {
	int kind = int(info.x + 0.05);
	vec2 p = UV * 2.0 - 1.0;
	vec4 c = tint;
	c.a *= clamp((info.z + info.w - now) / 6.0, 0.0, 1.0);
	if (kind == 0) { // both treads of a tank
		float edge = abs(p.y);
		float strip = smoothstep(0.50, 0.55, edge) * (1.0 - smoothstep(0.95, 1.0, edge));
		float cleat = fract(UV.x * info.y / 6.5);
		int style = int(fract(info.x) * 10.0 + 0.5); // the pattern the player chose
		float shape = cleat < 0.3 ? 1.3 : 0.88;
		if (style > 0) {
			float across = (edge - 0.75) / 0.25, along = UV.x * max(1.0, floor(info.y / 11.0 + 0.5)); // -1 to 1 over one tread
			if (style == 1) { shape = fract(along + abs(across) * 0.42) < 0.42 ? 2.6 : 0.35; }
			else if (style == 2) { shape = length(vec2((fract(along) - 0.5) * 2.4, across)) < 0.72 ? 2.7 : 0.3; }
			else { shape = abs(across - (abs(fract(along) - 0.5) * 4.0 - 1.0) * 0.6) < 0.42 ? 2.7 : 0.3; }
		}
		c.a *= strip * shape;
	} else if (kind == 1) {
		c.a *= texture(sheet, (vec2(3.0 + info.y, 2.0) + clamp(UV, 0.01, 0.99)) / vec2(16.0, 3.0)).a;
	} else if (kind == 2) {
		c.a *= 1.0 - smoothstep(0.7, 1.0, length(p));
		if (length(p - vec2(0.25)) < 0.5) { c = vec4(1.0, 0.94, 0.82, c.a * 0.6); }
	} else if (kind == 3) {
		vec4 s = texture(sheet, (vec2(6.0 + info.y, 2.0) + clamp(UV, 0.01, 0.99)) / vec2(16.0, 3.0));
		c = vec4(c.rgb * s.rgb, c.a * s.a);
	} else {
		c.rgb *= p.y < -0.2 ? 1.2 : 0.8;
	}
	COLOR = c;
}
