package com.maandhaga.exception;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Path;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.BindingResult;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.ApiResponse.FieldError;
import com.maandhaga.security.CurrentUser;

/**
 * Maps every failure to the {@link ApiResponse} envelope. Extends Spring's {@link ResponseEntityExceptionHandler}
 * so framework exceptions (404 unknown resource, 405, 415, missing parameters, upload size, ...) are covered too.
 * Unknown exceptions yield a generic 500 message; the real exception is only logged.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    static final String INTERNAL_MESSAGE = "An unexpected error occurred. Please try again later.";

    // ---------------------------------------------------------------- application exceptions

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiResponse<Void>> handleApi(ApiException ex) {
        if (ex.getStatus().is5xxServerError()) {
            log.error("API exception {}: {}", ex.getCode(), ex.getMessage(), ex);
        } else {
            log.debug("API exception {} ({}): {}", ex.getCode(), ex.getStatus().value(), ex.getMessage());
        }
        return json(ex.getStatus(), ApiResponse.error(ex.getCode(), ex.getMessage()));
    }

    // ---------------------------------------------------------------- validation

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return validationFailed(fieldErrors(ex.getBindingResult()));
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(HandlerMethodValidationException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldError> errors = new ArrayList<>();
        for (ParameterValidationResult result : ex.getParameterValidationResults()) {
            if (result instanceof ParameterErrors pe) {
                errors.addAll(fieldErrors(pe));
            } else {
                String name = result.getMethodParameter().getParameterName();
                result.getResolvableErrors().forEach(e ->
                        errors.add(new FieldError(name == null ? "parameter" : name, e.getDefaultMessage())));
            }
        }
        return validationFailed(sorted(errors));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleConstraintViolation(ConstraintViolationException ex) {
        List<FieldError> errors = new ArrayList<>();
        for (ConstraintViolation<?> v : ex.getConstraintViolations()) {
            errors.add(new FieldError(lastNode(v.getPropertyPath()), v.getMessage()));
        }
        return json(HttpStatus.BAD_REQUEST,
                ApiResponse.error("VALIDATION_FAILED", "Validation failed", sorted(errors)));
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        log.debug("Unreadable request body: {}", ex.getMessage());
        return body(HttpStatus.BAD_REQUEST,
                ApiResponse.error("MALFORMED_REQUEST", "Request body is missing or malformed"));
    }

    @Override
    protected ResponseEntity<Object> handleTypeMismatch(TypeMismatchException ex, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        String name = ex instanceof MethodArgumentTypeMismatchException m ? m.getName() : ex.getPropertyName();
        return body(HttpStatus.BAD_REQUEST, ApiResponse.error("INVALID_PARAMETER",
                "Invalid value for parameter" + (name == null ? "" : " '" + name + "'"),
                name == null ? null : List.of(new FieldError(name, "Invalid value"))));
    }

    // ---------------------------------------------------------------- security

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiResponse<Void>> handleAccessDenied(AccessDeniedException ex) {
        log.debug("Access denied: {}", ex.getMessage());
        if (!CurrentUser.isAuthenticated()) {
            // Anonymous callers must sign in first: 401, not 403.
            return json(HttpStatus.UNAUTHORIZED, ApiResponse.error("UNAUTHORIZED", "Authentication required"));
        }
        return json(HttpStatus.FORBIDDEN,
                ApiResponse.error("FORBIDDEN", "You do not have permission to perform this action"));
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiResponse<Void>> handleAuthentication(AuthenticationException ex) {
        log.debug("Authentication failure: {}", ex.getMessage());
        return json(HttpStatus.UNAUTHORIZED, ApiResponse.error("UNAUTHORIZED", "Authentication required"));
    }

    // ---------------------------------------------------------------- persistence

    /** Optimistic lock failures, deadlock victims and lock timeouts. */
    @ExceptionHandler(ConcurrencyFailureException.class)
    public ResponseEntity<ApiResponse<Void>> handleConcurrency(ConcurrencyFailureException ex) {
        log.warn("Concurrent update conflict: {}", ex.getMessage());
        return json(HttpStatus.CONFLICT, ApiResponse.error("CONCURRENT_UPDATE",
                "The resource was changed by another request. Please reload and try again."));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiResponse<Void>> handleDataIntegrity(DataIntegrityViolationException ex) {
        log.warn("Data integrity violation: {}", ex.getMostSpecificCause().getMessage());
        return json(HttpStatus.CONFLICT, ApiResponse.error("DATA_INTEGRITY",
                "The request conflicts with existing data or violates a data constraint"));
    }

    // ---------------------------------------------------------------- everything else

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleUnexpected(Exception ex) {
        log.error("Unhandled exception", ex);
        return json(HttpStatus.INTERNAL_SERVER_ERROR, ApiResponse.error("INTERNAL_ERROR", INTERNAL_MESSAGE));
    }

    /** Funnel for every framework exception handled by the superclass (404, 405, 415, missing params, ...). */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
            HttpStatusCode statusCode, WebRequest request) {
        HttpStatus status = HttpStatus.resolve(statusCode.value());
        String code;
        String message;
        if (statusCode.is5xxServerError()) {
            log.error("Server error handling request", ex);
            code = "INTERNAL_ERROR";
            message = INTERNAL_MESSAGE;
        } else if (status == HttpStatus.NOT_FOUND) {
            code = "NOT_FOUND";
            message = "Resource not found";
        } else if (status == HttpStatus.METHOD_NOT_ALLOWED) {
            code = "METHOD_NOT_ALLOWED";
            message = "Request method is not supported for this endpoint";
        } else {
            code = codeFor(status, statusCode);
            message = detailOf(ex, body, status);
        }
        HttpHeaders out = new HttpHeaders();
        if (headers != null) {
            out.putAll(headers);
        }
        out.setContentType(MediaType.APPLICATION_JSON);
        // A 406 cannot be rendered as JSON for a client that does not accept it.
        Object payload = status == HttpStatus.NOT_ACCEPTABLE ? null : ApiResponse.error(code, message);
        if (payload == null) {
            out.remove(HttpHeaders.CONTENT_TYPE);
        }
        return new ResponseEntity<>(payload, out, statusCode);
    }

    // ---------------------------------------------------------------- helpers

    private static String codeFor(HttpStatus status, HttpStatusCode raw) {
        if (status == null) {
            return "ERROR_" + raw.value();
        }
        return switch (status) {
            case BAD_REQUEST -> "BAD_REQUEST";
            case UNSUPPORTED_MEDIA_TYPE -> "UNSUPPORTED_MEDIA_TYPE";
            case NOT_ACCEPTABLE -> "NOT_ACCEPTABLE";
            case PAYLOAD_TOO_LARGE -> "PAYLOAD_TOO_LARGE";
            case SERVICE_UNAVAILABLE -> "SERVICE_UNAVAILABLE";
            default -> status.name();
        };
    }

    private static String detailOf(Exception ex, Object body, HttpStatus status) {
        if (body instanceof ProblemDetail pd && pd.getDetail() != null) {
            return pd.getDetail();
        }
        if (ex instanceof org.springframework.web.ErrorResponse er && er.getBody().getDetail() != null) {
            return er.getBody().getDetail();
        }
        return status != null ? status.getReasonPhrase() : "Request failed";
    }

    private ResponseEntity<Object> validationFailed(List<FieldError> errors) {
        return body(HttpStatus.BAD_REQUEST, ApiResponse.error("VALIDATION_FAILED", "Validation failed", errors));
    }

    private static List<FieldError> fieldErrors(BindingResult result) {
        List<FieldError> errors = new ArrayList<>();
        result.getFieldErrors().forEach(e -> errors.add(new FieldError(e.getField(), e.getDefaultMessage())));
        result.getGlobalErrors().forEach(e -> errors.add(new FieldError(e.getObjectName(), e.getDefaultMessage())));
        return sorted(errors);
    }

    private static List<FieldError> fieldErrors(ParameterErrors errors) {
        List<FieldError> out = new ArrayList<>();
        errors.getFieldErrors().forEach(e -> out.add(new FieldError(e.getField(), e.getDefaultMessage())));
        errors.getGlobalErrors().forEach(e -> out.add(new FieldError(e.getObjectName(), e.getDefaultMessage())));
        return out;
    }

    private static List<FieldError> sorted(List<FieldError> errors) {
        return errors.stream()
                .sorted(Comparator.comparing(FieldError::field, Comparator.nullsFirst(Comparator.naturalOrder()))
                        .thenComparing(FieldError::message, Comparator.nullsFirst(Comparator.naturalOrder())))
                .toList();
    }

    private static String lastNode(Path path) {
        String last = "";
        for (Path.Node node : path) {
            if (node.getName() != null) {
                last = node.getName();
            }
        }
        return last;
    }

    private static ResponseEntity<ApiResponse<Void>> json(HttpStatus status, ApiResponse<Void> payload) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(payload);
    }

    private static ResponseEntity<Object> body(HttpStatus status, ApiResponse<Void> payload) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(payload);
    }
}
