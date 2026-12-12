package com.maandhaga.service.impl;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.ProductCardDto;
import com.maandhaga.dto.response.WishlistDto;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.Wishlist;
import com.maandhaga.entity.WishlistItem;
import com.maandhaga.entity.enums.ProductStatus;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.exception.UnauthorizedException;
import com.maandhaga.repository.ProductRepository;
import com.maandhaga.repository.UserLockRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.repository.WishlistItemRepository;
import com.maandhaga.repository.WishlistRepository;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.service.CatalogQueryService;
import com.maandhaga.service.WishlistService;

@Service
@Transactional
public class WishlistServiceImpl implements WishlistService {

    private final WishlistRepository wishlistRepository;
    private final WishlistItemRepository itemRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final UserLockRepository userLockRepository;
    private final CatalogQueryService catalogQueryService;

    public WishlistServiceImpl(WishlistRepository wishlistRepository, WishlistItemRepository itemRepository,
            ProductRepository productRepository, UserRepository userRepository,
            UserLockRepository userLockRepository, CatalogQueryService catalogQueryService) {
        this.wishlistRepository = wishlistRepository;
        this.itemRepository = itemRepository;
        this.productRepository = productRepository;
        this.userRepository = userRepository;
        this.userLockRepository = userLockRepository;
        this.catalogQueryService = catalogQueryService;
    }

    @Override
    @Transactional(readOnly = true)
    public WishlistDto get() {
        long userId = CurrentUser.requireId();
        return wishlistRepository.findByUserId(userId).map(this::toDto).orElseGet(() -> new WishlistDto(List.of(), 0));
    }

    @Override
    public WishlistDto addItem(long productId) {
        long userId = CurrentUser.requireId();
        Wishlist wishlist = lockedWishlist(userId);
        Product product = productRepository.findById(productId)
                .filter(p -> p.getStatus() == ProductStatus.ACTIVE)
                .orElseThrow(() -> new NotFoundException("PRODUCT_NOT_FOUND", "Product not found"));
        if (!itemRepository.existsByWishlistIdAndProductId(wishlist.getId(), productId)) {
            WishlistItem item = new WishlistItem();
            item.setWishlist(wishlist);
            item.setProduct(product);
            itemRepository.saveAndFlush(item);
        }
        return toDto(wishlist);
    }

    @Override
    public WishlistDto removeItem(long productId) {
        long userId = CurrentUser.requireId();
        lockUser(userId);
        return wishlistRepository.findByUserId(userId).map(w -> {
            itemRepository.findByWishlistIdAndProductId(w.getId(), productId).ifPresent(itemRepository::delete);
            itemRepository.flush();
            return toDto(w);
        }).orElseGet(() -> new WishlistDto(List.of(), 0));
    }

    private void lockUser(long userId) {
        userLockRepository.lockById(userId).orElseThrow(() -> new UnauthorizedException("Authentication required"));
    }

    private Wishlist lockedWishlist(long userId) {
        lockUser(userId);
        return wishlistRepository.findByUserId(userId).orElseGet(() -> {
            Wishlist w = new Wishlist();
            w.setUser(userRepository.getReferenceById(userId));
            return wishlistRepository.saveAndFlush(w);
        });
    }

    private WishlistDto toDto(Wishlist wishlist) {
        List<Product> products = itemRepository.findByWishlistIdOrderByCreatedAtDescIdDesc(wishlist.getId()).stream()
                .map(WishlistItem::getProduct).toList();
        List<ProductCardDto> cards = catalogQueryService.toCards(products);
        return new WishlistDto(cards, cards.size());
    }
}
