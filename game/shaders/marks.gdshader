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
	int kind = int(info.x + 0.5);
	vec2 p = UV * 2.0 - 1.0;
	vec4 c = tint;
	c.a *= clamp((info.z + info.w - now) / 6.0, 0.0, 1.0);
	if (kind == 0) { // both treads of a tank
		float edge = abs(p.y);
		float strip = smoothstep(0.50, 0.55, edge) * (1.0 - smoothstep(0.95, 1.0, edge));
		float cleat = fract(UV.x * info.y / 6.5);
		c.a *= strip * (cleat < 0.3 ? 1.3 : 0.88);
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
