// Team colour, live: final pixel = base picture + mask * colour. Lighting still uses the normal map.
shader_type canvas_item;
uniform sampler2D mask : filter_linear_mipmap;
uniform vec4 team : source_color = vec4(0.23, 0.5, 0.94, 1.0);
uniform float flash = 0.0; // 1 = just hit
void fragment() {
	vec3 c = COLOR.rgb + texture(mask, UV).r * team.rgb;
	COLOR.rgb = c + (c * 0.8 + 0.25) * flash;
}
