package com.maandhaga.service.impl;

import java.util.List;

import org.springframework.stereotype.Component;

import com.maandhaga.dto.response.AdminReturnDto;
import com.maandhaga.dto.response.RefundSummaryDto;
import com.maandhaga.dto.response.ReturnDto;
import com.maandhaga.entity.InventoryMovement;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.OrderItem;
import com.maandhaga.entity.Refund;
import com.maandhaga.entity.ReturnRequest;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.InventoryMovementType;
import com.maandhaga.repository.InventoryMovementRepository;
import com.maandhaga.repository.RefundRepository;
import com.maandhaga.service.ReturnReason;

/** Entity to DTO mapping for returns. Every method must run inside a transaction (lazy references). */
@Component
public class ReturnAssembler {

    /** Reference written on the ledger rows of a restock done while receiving a return. */
    static String restockReference(Long returnId) {
        return "RETURN-" + returnId;
    }

    private final RefundRepository refundRepository;
    private final InventoryMovementRepository movementRepository;

    public ReturnAssembler(RefundRepository refundRepository, InventoryMovementRepository movementRepository) {
        this.refundRepository = refundRepository;
        this.movementRepository = movementRepository;
    }

    public ReturnDto toDto(ReturnRequest r) {
        Order o = r.getOrder();
        OrderItem i = r.getOrderItem();
        return new ReturnDto(r.getId(), o.getId(), o.getOrderNumber(), i.getId(), i.getProductName(), i.getSku(),
                i.getSizeLabel(), i.getColorName(), i.getImageUrl(), i.getUnitPrice(), r.getQuantity(), r.getType(),
                r.getReason(), reasonLabel(r.getReason()), r.getComments(), r.getStatus(), r.getAdminNote(),
                refunds(r), r.getCreatedAt(), r.getUpdatedAt());
    }

    public List<ReturnDto> toDtos(List<ReturnRequest> returns) {
        return returns.stream().map(this::toDto).toList();
    }

    public AdminReturnDto toAdminDto(ReturnRequest r) {
        Order o = r.getOrder();
        OrderItem i = r.getOrderItem();
        User u = r.getUser();
        Integer restocked = null;
        if (ReturnFlow.BACK_WITH_US.contains(r.getStatus())) {
            restocked = movementRepository.findByReferenceOrderByIdAsc(restockReference(r.getId())).stream()
                    .filter(m -> m.getType() == InventoryMovementType.RESTOCK)
                    .mapToInt(InventoryMovement::getQuantity).sum();
        }
        return new AdminReturnDto(r.getId(), o.getId(), o.getOrderNumber(), o.getStatus(), o.getPaymentMethod(),
                o.getPaymentStatus(), o.getTotalAmount(), o.getDeliveredAt(), u.getId(), u.getName(), u.getEmail(),
                o.getCustomerPhone(), i.getId(), i.getProductName(), i.getSku(), i.getSizeLabel(), i.getColorName(),
                i.getImageUrl(), i.getUnitPrice(), i.getQuantity(), r.getQuantity(), r.getType(), r.getReason(),
                reasonLabel(r.getReason()), r.getComments(), r.getStatus(), r.getAdminNote(),
                ReturnFlow.allowedActions(r.getStatus()), restocked, refunds(r), r.getCreatedAt(), r.getUpdatedAt());
    }

    private List<RefundSummaryDto> refunds(ReturnRequest r) {
        return refundRepository.findByReturnRequestIdOrderByIdAsc(r.getId()).stream()
                .map(f -> summary(f)).toList();
    }

    static RefundSummaryDto summary(Refund f) {
        return new RefundSummaryDto(f.getId(), f.getAmount(), f.getStatus(), f.getProcessedAt());
    }

    static String reasonLabel(String code) {
        try {
            return ReturnReason.valueOf(code).label();
        } catch (IllegalArgumentException | NullPointerException e) {
            return code;
        }
    }
}
