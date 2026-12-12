package com.maandhaga.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.MenuItem;
import com.maandhaga.entity.enums.MenuGroup;

public interface MenuItemRepository extends JpaRepository<MenuItem, Long> {

    /** All items, grouped by menu then display order (admin editor). */
    List<MenuItem> findAllByOrderByMenuAscSortOrderAscIdAsc();

    List<MenuItem> findByMenuOrderBySortOrderAscIdAsc(MenuGroup menu);

    /** Active items of every menu (public site config); callers group by menu. */
    List<MenuItem> findByActiveTrueOrderByMenuAscSortOrderAscIdAsc();

    List<MenuItem> findByMenuAndActiveTrueOrderBySortOrderAscIdAsc(MenuGroup menu);
}
