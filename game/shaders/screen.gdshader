// Over the whole picture: the night, a warm or cool tint, darker corners, and red corners when the tank is nearly gone.
shader_type canvas_item;
render_mode unshaded;
uniform sampler2D dark_map : filter_linear, repeat_disable;
uniform vec4 night : source_color = vec4(0.024, 0.04, 0.1, 0.0); // a = how dark
uniform vec4 sun : source_color = vec4(0.0);
uniform vec4 haze = vec4(0.0); // a rain front
uniform float hurt = 0.0;
uniform float bolt = 0.0;
vec4 over(vec4 low, vec4 top) { // two see-through layers become one
	float a = top.a + low.a * (1.0 - top.a);
	return vec4((top.rgb * top.a + low.rgb * low.a * (1.0 - top.a)) / max(a, 0.0001), a);
}
void fragment() {
	vec4 c = vec4(night.rgb, night.a > 0.0 ? night.a * texture(dark_map, UV).r : 0.0);
	c = over(c, sun);
	c = over(c, haze);
	float d = length((UV - 0.5) * 2.0);
	float corner = d < 0.98 ? smoothstep(0.55, 0.98, d) * 0.12 : 0.12 + (d - 0.98) * 0.8;
	c = over(c, vec4(0.03, 0.02, 0.06, clamp(corner, 0.0, 0.5)));
	c = over(c, vec4(0.78, 0.0, 0.0, hurt * smoothstep(0.55, 1.35, d)));
	c = over(c, vec4(0.84, 0.91, 1.0, bolt));
	COLOR = c;
}
