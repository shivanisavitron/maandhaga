package com.maandhaga.service.cms;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.cms.MenuItemRequest;
import com.maandhaga.dto.request.cms.MenuReorderRequest;
import com.maandhaga.dto.response.cms.CmsAdminDtos.MenuItemDto;
import com.maandhaga.entity.MenuItem;
import com.maandhaga.entity.enums.MenuGroup;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.repository.MenuItemRepository;

/** Navigation menu items (header, footer columns, social), ordered per menu. */
@Service
@Transactional(readOnly = true)
public class MenuAdminService {

    private final MenuItemRepository repository;
    private final SiteConfigService siteConfig;

    public MenuAdminService(MenuItemRepository repository, SiteConfigService siteConfig) {
        this.repository = repository;
        this.siteConfig = siteConfig;
    }

    /** All items ordered by menu then position; {@code menu} filters when not null. */
    public List<MenuItemDto> list(MenuGroup menu) {
        List<MenuItem> items = menu == null ? repository.findAllByOrderByMenuAscSortOrderAscIdAsc()
                : repository.findByMenuOrderBySortOrderAscIdAsc(menu);
        return items.stream().map(MenuItemDto::from).toList();
    }

    public MenuItemDto get(Long id) {
        return MenuItemDto.from(find(id));
    }

    @Transactional
    public MenuItemDto create(MenuItemRequest request) {
        MenuItem m = new MenuItem();
        apply(m, request);
        m.setSortOrder(request.sortOrder() != null ? request.sortOrder() : nextOrder(request.menu()));
        m = repository.save(m);
        siteConfig.evict();
        return MenuItemDto.from(m);
    }

    @Transactional
    public MenuItemDto update(Long id, MenuItemRequest request) {
        MenuItem m = find(id);
        MenuGroup before = m.getMenu();
        apply(m, request);
        if (request.sortOrder() != null) {
            m.setSortOrder(request.sortOrder());
        } else if (before != request.menu()) {
            m.setSortOrder(nextOrder(request.menu()));
        }
        m = repository.save(m);
        siteConfig.evict();
        return MenuItemDto.from(m);
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(find(id));
        siteConfig.evict();
    }

    /** Sets the order of one menu: {@code ids} must be exactly the items of that menu. */
    @Transactional
    public List<MenuItemDto> reorder(MenuReorderRequest request) {
        List<MenuItem> scope = repository.findByMenuOrderBySortOrderAscIdAsc(request.menu());
        List<MenuItem> arranged = Ordering.arrange(scope, request.ids());
        for (int i = 0; i < arranged.size(); i++) {
            arranged.get(i).setSortOrder((i + 1) * Ordering.STEP);
        }
        repository.saveAll(arranged);
        siteConfig.evict();
        return list(request.menu());
    }

    private MenuItem find(Long id) {
        return repository.findById(id).orElseThrow(() -> new NotFoundException("Menu item not found"));
    }

    private int nextOrder(MenuGroup menu) {
        return Ordering.nextAfter(repository.findByMenuOrderBySortOrderAscIdAsc(menu), MenuItem::getSortOrder);
    }

    private static void apply(MenuItem m, MenuItemRequest r) {
        m.setMenu(r.menu());
        m.setLabel(r.label().trim());
        m.setUrl(r.url().trim());
        if (r.active() != null) {
            m.setActive(r.active());
        }
        if (r.openInNewTab() != null) {
            m.setOpenInNewTab(r.openInNewTab());
        }
    }
}
