// Desktop tweaks: the overview.
t.checks(async check => {
    const s = t.settingsOf('desktop-tweaks');
    const set = (key, value) => typeof value === 'boolean' ? s.set_boolean(key, value) : s.set_int(key, value);
    /** Changes a setting: `test` is true while it is changed, and not before and after. */
    const one = async (key, value, test, name = key) => {
        const ask = async () => {
            try {
                return await test();
            } catch (e) {
                return `threw ${e}`;
            }
        };
        check(`${name}: not yet`, await ask(), false);
        set(key, value);
        await t.wait(250);
        check(name, await ask());
        s.reset(key);
        await t.wait(250);
        check(`${name}: and back`, await ask(), false);
    };

    const {_controls: controls} = Main.overview._overview;
    const {dash, _thumbnailsBox: thumbnails, _workspacesDisplay: display} = controls;
    const bar = t.bar.options.settings;
    const close = async () => {
        Main.overview.hide();
        await t.until(() => !Main.overview.visible, 2500);
    };
    const inOverview = look => async () => {
        Main.overview.show();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress, 2500);
        await t.wait(150);
        const result = await look();
        await close();
        return result;
    };
    const inAppGrid = look => async () => {
        Main.overview.showApps();
        await t.until(() => Main.overview.visible && !Main.overview.animationInProgress, 2500);
        await t.wait(200);
        const result = await look();
        await close();
        return result;
    };
    await t.closeAll();
    await close();
    await one('overlay-key', false, async () => {
        await t.keys('Super_L');
        await t.wait(400);
        const closed = !Main.overview.visible;
        await close();
        return closed;
    });
    await one('double-super-to-appgrid', false, async () => {
        await t.keys('Super_L');
        await t.keys('Super_L');
        await t.until(() => !Main.overview.animationInProgress, 2500);
        await t.wait(200);
        const closed = !Main.overview.visible;
        await close();
        return closed;
    });

    // GNOME's dock is there only if the bar leaves it.
    bar.set_boolean('stockgs-keep-dash', true);
    await t.wait(300);
    await t.open('Three', 'three');
    await one('dash', false, inOverview(() => !dash.mapped));
    await one('dash-icon-size', 32, inOverview(() => dash.iconSize === 32));
    await one('dash-separator', false, inOverview(() => dash._separator.width === 0));
    await one('dash-app-running', false, inOverview(() =>
        dash._box.get_children().map(c => c.child?._delegate?._dot).find(d => d?.mapped).get_theme_node().get_background_color().alpha === 0));
    await one('show-apps-button', false, inOverview(() => !dash._showAppsIcon.mapped));
    bar.reset('stockgs-keep-dash');
    await t.closeAll();

    await one('search', false, inOverview(() => !controls._searchEntryBin.mapped));
    await one('type-to-search', false, inOverview(async () => {
        await t.keys('t');
        await t.wait(300);
        const quiet = !controls._searchController.searchActive;
        controls._searchController.reset();
        await t.wait(200);
        return quiet;
    }));
    await one('workspace-switcher-should-show', true, inOverview(() => thumbnails.mapped));
    set('workspace-switcher-should-show', true);
    await one('workspace', false, inOverview(() => !thumbnails.mapped));
    await one('workspace-switcher-size', 15, inOverview(() => thumbnails.height > Main.layoutManager.primaryMonitor.height * 0.1));
    s.reset('workspace-switcher-should-show');
    const gap = () => t.box(display._workspacesViews[0])[1];
    let normal = 0;
    await inOverview(() => {
        normal = gap();
    })();
    await one('controls-manager-spacing-size', 100, inOverview(() => gap() > normal + 30));
    await one('workspaces-in-app-grid', false, inAppGrid(() => t.box(display)[3] < 5));
    await one('workspace-background-corner-size', 1, inOverview(() =>
        display._workspacesViews[0]._workspaces[0]._background._bgManager.backgroundActor.content.rounded_clip_radius === 0));
    await one('workspace-peek', false, inOverview(() => {
        const [, next] = display._workspacesViews[0]._workspaces;
        return t.box(next)[0] >= Main.layoutManager.primaryMonitor.width;
    }));
    await t.open('One', 'one');
    const picture = () => display._workspacesViews[0]._workspaces[0]._windows[0];
    await one('window-picker-icon', false, inOverview(() => !picture()._icon.mapped));
    await one('window-preview-caption', false, inOverview(async () => {
        await t.over(picture());
        await t.wait(500);
        return !picture()._title.mapped;
    }));
    await one('window-preview-close-button', false, inOverview(async () => {
        await t.over(picture());
        await t.wait(500);
        return !picture()._closeButton.mapped;
    }));
    await t.closeAll();
});
