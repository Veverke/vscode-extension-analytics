import type { ExtensionEntry } from '../../types/schema';
import { getExtensionIconUrl } from '../../utils/icons';

interface Props {
  extension: ExtensionEntry;
}

/**
 * Extension identity block shared by every workspace: icon, name, full id,
 * and the external Marketplace / Open VSX / GitHub links.
 */
export default function ExtensionHeader({ extension }: Props) {
  return (
    <div className="extension-header">
      <div className="extension-header__icon">
        <img
          src={getExtensionIconUrl(extension.namespace, extension.name)}
          alt={`${extension.displayName} icon`}
          loading="lazy"
          onError={(event) => {
            const target = event.currentTarget;
            target.style.display = 'none';
            target.parentElement!.textContent = '🧩';
          }}
        />
      </div>
      <div className="extension-header__info">
        <h1>{extension.displayName}</h1>
        <div className="extension-header__id">{extension.id}</div>
        <div className="extension-header__links">
          <a
            href={`https://marketplace.visualstudio.com/items?itemName=${extension.id}`}
            target="_blank"
            rel="noreferrer"
            className="extension-header__link"
          >
            <span className="extension-header__link-icon">↗</span>
            VS Marketplace
          </a>
          <a
            href={`https://open-vsx.org/extension/${extension.namespace}/${extension.name}`}
            target="_blank"
            rel="noreferrer"
            className="extension-header__link"
          >
            <span className="extension-header__link-icon">↗</span>
            Open VSX
          </a>
          <a
            href={`https://github.com/${extension.githubRepo}`}
            target="_blank"
            rel="noreferrer"
            className="extension-header__link"
          >
            <span className="extension-header__link-icon">↗</span>
            GitHub Repo
          </a>
        </div>
      </div>
    </div>
  );
}
