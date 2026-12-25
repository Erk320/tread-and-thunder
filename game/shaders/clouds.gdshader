// Shadows of clouds drifting over the map.
shader_type canvas_item;
render_mode unshaded;
uniform sampler2D clouds : filter_linear, repeat_enable;
uniform vec2 size;
uniform float strength = 0.12;
void fragment() {
	COLOR = vec4(0.0, 0.0, 0.08, texture(clouds, (UV * size - vec2(16.0, 7.2) * TIME) / 2304.0).r * strength);
}
