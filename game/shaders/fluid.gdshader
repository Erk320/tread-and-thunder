// Moving light on water and lava, on top of the painted ground.
shader_type canvas_item;
render_mode unshaded, blend_add;
uniform sampler2D ripples : filter_linear, repeat_enable;
uniform vec2 size;   // of the map in world units
uniform vec3 colour : source_color;
uniform float zoom = 159.0; // world units per repeat
uniform float speed = 13.0;
uniform vec2 at = vec2(0.0); // where it begins on the map
uniform float level = 1.0;
void fragment() {
	float where = texture(TEXTURE, UV).a * level;
	vec2 w = UV * size + at;
	vec2 sway = vec2(sin(TIME * 0.5) * 6.0, 0.0);
	float a = texture(ripples, (w + sway + vec2(-TIME, TIME * 0.42) * speed) / zoom).r;
	float b = texture(ripples, (w - sway + vec2(TIME, -TIME * 0.6) * speed) / (zoom * 1.37)).r;
	COLOR = vec4(colour * a * b * where, 1.0);
}
