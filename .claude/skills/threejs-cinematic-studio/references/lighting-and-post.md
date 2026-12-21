# Lighting, exposure and post-processing

Start with motivated light: sun/window/practical/studio softbox, environment bounce and controlled fill. Decide key direction, shadow softness, color contrast and where darkness is intentional. Keep the dominant light and visible environment coherent. Use a neutral test plane and hero material swatches. Do not solve missing illumination by adding arbitrary ambient intensity.

## Lighting recipes

Product: broad key reflection to reveal curvature, darker/bright cards or environment for edge definition, restrained fill and optional rim. Documentary exterior: coherent sun elevation and shadow direction, sky fill and depth haze. Interior: motivated windows or practicals; fake bounce or use supported baked/probe lighting as appropriate. Stylized: intentionally grouped light values and clear shape separation, not physically accurate by default.

Set shadow camera bounds to the actual subject, adjust map size by final pixel footprint, and tune bias/normalBias against acne and detached shadows. Use contact grounding and AO carefully; excessive AO dirties the entire model. Use real lights where emissive objects should illuminate surroundings; emission alone does not guarantee GI in raster rendering. For reflective heroes use coherent environment/reflection approximations and test moving camera views.

## Image pipeline

Keep linear-light shading and a single owner for tone mapping and output encoding. Confirm the installed renderer/composer path, especially WebGL OutputPass versus WebGPU/TSL render pipeline. Apply HDR effects before final display transform when supported. Evaluate exposure against intended delivery display, preserve highlight shape and shadow detail. ACES/AgX/Neutral choices depend on version and desired look; do not stack tone maps. Grade warm/cool by motivated light and local color, not an indiscriminate tint. Use bloom only for credible bright sources, depth of field only where story and lens justify it, grain subtly and consistently. Motion blur is a temporal effect; do not use static smear as a substitute unless stylized.

Review with all post off, then add effects individually. Check clipped highlights, crushed shadows, halos, transparent edges, banding, flicker and unintended focus loss. Keep labels sharp if their purpose is information. Test representative frames across exposure changes and moving shots.
