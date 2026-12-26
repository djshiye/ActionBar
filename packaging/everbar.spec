%global uuid everbar@djshiye.github.io
%global extdir %{_datadir}/gnome-shell/extensions/%{uuid}
# Oldest GNOME Shell the package is installable on. Keep in step with "shell-version" in metadata.json.
%global min_shell 51

# The one source of truth for the version is "version-name" in the extension's metadata.json. It is read
# here when the spec is parsed (rpmbuild and rpmspec run from the repository root, as the Release workflow
# does); `--define "everbar_version X"` overrides it. %%check refuses a package whose metadata.json differs.
%{!?everbar_version:%global everbar_version %{lua:
local f = assert(io.open("metadata.json"), "run rpmbuild from the repository root")
local v = f:read("*a"):match('"version%-name"%s*:%s*"([0-9.]+)"')
f:close()
assert(v, "no version-name in metadata.json")
print(v)}}

Name:           everbar
Version:        %{everbar_version}
Release:        1%{?dist}
Summary:        One bar for your apps, windows and system menus on GNOME

# Fedora's naming convention for shell extensions; the short name is easier to type.
Provides:       gnome-shell-extension-everbar = %{version}-%{release}

License:        GPL-2.0-or-later
URL:            https://github.com/djshiye/Everbar
# git archive of the repository, with the prefix everbar-<version>/
Source0:        %{name}-%{version}.tar.gz
BuildArch:      noarch

# glib-compile-schemas
BuildRequires:  glib2
BuildRequires:  bash
BuildRequires:  tar

Requires:       gnome-shell >= %{min_shell}
# glib2's file trigger compiles the schemas installed below into gschemas.compiled
Requires:       glib2
# everbar-enable is a gjs script
Requires:       gjs
# The settings window
Requires:       gtk4
Requires:       libadwaita

%description
Everbar puts your apps, windows, clock and system menus on one bar, on any edge of every screen, with
window previews, badges and number keys. It also shows, hides and moves parts of GNOME, opens windows at the
size and place you left them, snaps them into place, turns extensions on and off, and can keep the screen
awake, show how busy the computer is and the files on your desktop. It takes the place of Dash to Panel, Just
Perfection, Deja Window and Extension List, bringing their settings over the first time, and of extensions for
snapping, keeping awake, system monitoring and desktop icons.

Enable it with the everbar-enable command (a freshly installed system extension is unknown to the
running shell, so `gnome-extensions enable` fails until the next login) and log out and back in.

The package also installs /etc/yum.repos.d/everbar.repo and the key its packages are signed with, so
`dnf upgrade` brings new versions.

%prep
%autosetup -n %{name}-%{version}

%build
# Nothing to do: the extension is plain JavaScript.

%install
sh packaging/install-tree.sh "$PWD" %{buildroot}
# Where `dnf upgrade` finds new versions, and the public key its packages are signed with.
install -Dm644 packaging/everbar.repo %{buildroot}%{_sysconfdir}/yum.repos.d/everbar.repo
install -Dm644 packaging/RPM-GPG-KEY-everbar %{buildroot}%{_sysconfdir}/pki/rpm-gpg/RPM-GPG-KEY-everbar
install -d %{buildroot}%{_docdir}/%{name} %{buildroot}%{_licensedir}/%{name}
for f in README.md docs/INSTALL.md docs/SIGNING.md; do
    if [ -f "$f" ]; then install -pm644 "$f" %{buildroot}%{_docdir}/%{name}/; fi
done
if [ -f LICENSE ]; then install -pm644 LICENSE %{buildroot}%{_licensedir}/%{name}/; fi

%check
cd %{buildroot}%{extdir}
for f in extension.js prefs.js metadata.json stylesheet.css schemas/gschemas.compiled; do test -s "$f"; done
grep -q '"uuid": "%{uuid}"' metadata.json
grep -q '"version-name": "%{version}"' metadata.json
glib-compile-schemas --strict --dry-run %{buildroot}%{_datadir}/glib-2.0/schemas
test -x %{buildroot}%{_bindir}/everbar-enable

%files
%{_bindir}/everbar-enable
%{extdir}/
%{_datadir}/glib-2.0/schemas/org.gnome.shell.extensions.everbar*.gschema.xml
%config(noreplace) %{_sysconfdir}/yum.repos.d/everbar.repo
%{_sysconfdir}/pki/rpm-gpg/RPM-GPG-KEY-everbar
%{_docdir}/%{name}
%{_licensedir}/%{name}

%changelog
* Sat Dec 26 2026 Dino Klisura <115914552+djshiye@users.noreply.github.com> - 1.0.2-1
- Less work for everything on the bar, and a faster start

* Sat Dec 26 2026 Dino Klisura <115914552+djshiye@users.noreply.github.com> - 1.0.1-1
- Dash to Panel's see-through window previews are brought over with their switch.

* Fri Dec 25 2026 Dino Klisura <115914552+djshiye@users.noreply.github.com> - 1.0.0-1
- First release
