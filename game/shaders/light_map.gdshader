// Night maps: every light takes some darkness away. Drawn into a small picture that starts white (= fully dark).
shader_type canvas_item;
render_mode unshaded, blend_mul;
varying flat vec4 info;
varying flat float strength;
void vertex() {
	info = INSTANCE_CUSTOM;
	strength = COLOR.a;
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float a;
	if (info.x < 0.5) { a = pow(max(0.0, 1.0 - length(p)), 1.7); }
	else {
		float x = UV.x, y = p.y * 0.3125;
		a = clamp(1.0 - length(vec2(x, y)), 0.0, 1.0) * smoothstep(0.42, 0.12, abs(atan(y, x + 0.023))) * (0.4 + 0.6 * min(1.0, x * 10.0));
	}
	COLOR = vec4(vec3(1.0 - a * strength), 1.0);
}
