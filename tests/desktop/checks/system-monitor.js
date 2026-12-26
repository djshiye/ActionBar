// System monitor: real numbers on the bar, a menu with graphs, and nothing left when it is off.
t.checks(async check => {
    const s = t.settingsOf('system-monitor');
    const main = t.extension.getSettings();
    s.settings_schema.list_keys().forEach(k => s.reset(k));
    check('off at first', Main.panel.statusArea['everbar-system-monitor'] === undefined);
    main.set_strv('parts-off', ['keep-awake', 'desktop-icons']);
    s.set_int('interval', 1);
    await t.wait(2600);
    const button = () => Main.panel.statusArea['everbar-system-monitor'];
    const part = key => button()._parts.find(p => p.part.key === key);
    check('a share of the processor', /^\d+%$/.test(part('show-processor').text.text));
    check('a share of the memory', /^\d+%$/.test(part('show-memory').text.text));
    check('no network until it is wanted', part('show-network').chip.visible, false);
    s.set_boolean('show-network', true);
    check('the network', /\/s$|–/.test(part('show-network').text.text) && part('show-network').chip.visible);
    // This computer may have no sensor.
    t.extension._running.get('system-monitor')._button.show_({processor: 1, memory: {used: 95e9, total: 100e9, share: 0.95}, temperature: 95, network: {down: 1e6, up: 2e3}});
    check('warm and full stand out', ['show-processor', 'show-memory', 'show-temperature'].map(k => part(k).chip.has_style_pseudo_class('high')), [false, true, true]);
    check('all of it has a name', button().accessible_name, 'System monitor: Processor 100%, Memory 95%, Temperature 95°, Network 1.0 MB/s');
    t.extension._running.get('system-monitor')._button.show_({processor: 1, memory: null, temperature: null, network: null});
    check('but not what isn’t shown', button().accessible_name, 'System monitor: Processor 100%, Memory –, Network –');
    t.extension._running.get('system-monitor')._button.show_({processor: 1, memory: {used: 95e9, total: 100e9, share: 0.95}, temperature: 95, network: {down: 1e6, up: 2e3}});
    check('degrees', part('show-temperature').text.text, '95°');
    s.set_boolean('fahrenheit', true);
    check('Fahrenheit', part('show-temperature').text.text, '203°');
    s.set_boolean('fahrenheit', false);
    await t.wait(50);
    const width = button().width;
    button().menu.open(false);
    await t.wait(1500);
    check('the menu says more', /^[\d.]+ of [\d.]+ GiB$/.test(part('show-memory').more.text));
    check('graphs', part('show-memory').graph.visible && part('show-memory').graph.width > 100);
    button().menu.close(false);
    // As before, but for the numbers.
    t.extension._running.get('system-monitor')._button.show_({processor: 0.02, memory: {used: 5e9, total: 100e9, share: 0.05}, temperature: 41, network: {down: 0, up: 0}});
    check('the button keeps its width', Math.abs(button().width - width) <= 8);
    for (const k of ['show-processor', 'show-memory', 'show-temperature', 'show-network'])
        s.set_boolean(k, false);
    check('nothing chosen, no button', button().visible, false);
    s.settings_schema.list_keys().forEach(k => s.reset(k));
    const {_reader: reader} = t.extension._running.get('system-monitor');
    main.reset('parts-off');
    await t.wait(300);
    check('gone', [button() === undefined, reader._cancellable.is_cancelled()], [true, true]);
});
