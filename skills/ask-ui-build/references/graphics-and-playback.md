# Check the data, drawing and next action

Read only the parts that match the work. Start with a small permitted example whose expected answer can be read or calculated independently of the renderer. Retain the source values, units, selected object and observation time. Use settled layout for geometry checks and inspect intermediate frames for motion. If a claim depends on unavailable data or timing, leave it open.

## A chart that can be read and operated

1. **Check the encoding.** Decide whether spacing represents elapsed time or discrete categories. On a linear time axis spanning 10:00 to 14:00, 10:01 is 1/240 of the plot width from the start. Three equally spaced marks would misstate those intervals. With categorical spacing, make the categories clear. Keep a continuous series on one axis as space narrows. Compare labels in the actual font, preserve important endpoints and reduce label frequency without changing the domain.
2. **Try values that disagree.** Make the selected point different from the maximum. Include a measured zero, a very small positive value and a gap. Check baselines, units, outlines and minimum mark sizes. Never imply a measurement in a gap. Inspect a turn between rising and falling segments for invented peaks or troughs. Use straight segments or bounded interpolation where appropriate. Distinguish a modeled estimate from an observation.
3. **Check what a press selects.** Use the displayed plot bounds after padding, scaling and reflow. Press below both endpoints, an interior mark and a peak. Compare the actual selected record, displayed time, numeric readout and accessible value. A slider representing elapsed time follows the plot scale. An ordinal stepper can select records independently if the mapping is clear. For crowded marks, keep the overview and offer precise keyboard or separate controls.
4. **Preserve the evidence.** Keep source values available through accessible text or a table, including after rounding, filtering or resizing. Use the same accepted revision in all views. A table alone cannot satisfy a request for a diagram. Change the selection and test a late response, missing data and optional renderer failure where relevant.

## Playback and moving targets

- Drive the position, trace, readout, thumb and accessible value from one logical playback position. Define how it maps to source time, including pauses, gaps and any time compression. A value of 62° should agree with the vertical scale. A decorative path suggesting a point directly overhead can contradict the label.
- Pause and seek to the same instant from both directions, then jump directly. Compare the resulting frame and values just before, at and after a boundary. Distinguish replayable display from actions with side effects. Stepping back over an event must not repeat a submission. Check the result with reduced motion and an equivalent manual path.
- Compare the first visible response **and** the next successful action. Press a row while its neighbors change and trace the actual target through release and activation. Repeat with immediate reordering. Removing animation can still put a different item under the pointer. Keep consequential actions stable and identify the affected item. Check contrast halfway through fades as well as at rest.

## Diagrams and expensive views

For a diagram, trace a connection end to end. Compare label collisions, crossings, direction, alignment and keyboard order on the same graph. Exercise pointer, touch, keyboard and supported alternatives to dragging through the final data change, cancellation and any undo.

When load is material, compare initial work with a panel closed, first open, search, reopen and frequent updates. Count visible and updated objects separately. Check whether hidden choices or inactive scenes are still being built. Compare SVG, canvas or an existing component only when the choice matters. Hold data, visible area, device scale and actions constant. Measure response, memory where available and hit accuracy. Check readable labels, keyboard access and equivalent semantics before choosing. Do not infer a cutoff from item count alone.
