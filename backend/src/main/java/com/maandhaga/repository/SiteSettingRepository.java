package com.maandhaga.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.maandhaga.entity.SiteSetting;

public interface SiteSettingRepository extends JpaRepository<SiteSetting, Long> {

    Optional<SiteSetting> findBySettingKey(String settingKey);

    List<SiteSetting> findBySettingKeyIn(Collection<String> settingKeys);

    List<SiteSetting> findAllByOrderBySettingGroupAscSettingKeyAsc();

    List<SiteSetting> findBySettingGroupOrderBySettingKeyAsc(String settingGroup);
}
