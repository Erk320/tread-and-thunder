// The shape of a picture as a soft shadow.
shader_type canvas_item;
render_mode unshaded;
uniform vec3 colour : source_color = vec3(0.06, 0.05, 0.1);
uniform float strength = 0.42;
varying float fade;
void vertex() { fade = COLOR.a; }
void fragment() {
	vec2 e = TEXTURE_PIXEL_SIZE * 5.0;
	float a = texture(TEXTURE, UV).a * 0.4 + (texture(TEXTURE, UV + e).a + texture(TEXTURE, UV - e).a + texture(TEXTURE, UV + vec2(e.x, -e.y)).a + texture(TEXTURE, UV + vec2(-e.x, e.y)).a) * 0.15;
	COLOR = vec4(colour, a * strength * fade);
}
