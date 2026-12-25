// A flag in the wind: the cloth hangs on its left edge and waves more towards the right.
shader_type canvas_item;
uniform vec4 colour : source_color = vec4(1.0);
uniform float phase = 0.0;
void fragment() {
	float x = UV.x, room = 0.16; // empty room above and below the cloth for the waves
	float wave = sin(TIME * 5.0 + phase - x * 5.0) * 0.12 * x, slope = -cos(TIME * 5.0 + phase - x * 5.0) * x;
	float y = (UV.y - wave - room) / (1.0 - 2.0 * room), e = fwidth(y) + 0.001;
	vec3 c = colour.rgb * (1.0 + 0.34 * slope);
	c *= 0.86 + 0.14 * smoothstep(0.0, 0.12, x);
	COLOR = vec4(c, colour.a * clamp(y / e + 0.5, 0.0, 1.0) * clamp((1.0 - y) / e + 0.5, 0.0, 1.0));
}
